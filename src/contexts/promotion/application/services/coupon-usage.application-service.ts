import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import type {
  ConfirmCouponRedemptionsContractInput,
  PromotionCouponUsageService,
  ReleaseCouponReservationsContractInput,
  ReserveCouponUsagesContractInput,
  ReservedCouponUsageContractView,
} from '../../contracts/coupon-usage.contract.js';
import type {
  ConfirmPromotionRedemptionsContractInput,
  PromotionUsageService,
  PublicCouponPromotionSummary,
  ReleasePromotionReservationsContractInput,
  ReleasePromotionReservationsContractResult,
  ReservePromotionUsagesContractInput,
  ReservePromotionUsagesContractResult,
  ValidateCouponCodeExtendedInput,
  ValidateCouponCodeExtendedResult,
} from '../../contracts/promotion-usage.contract.js';
import { InvalidCouponDataError } from '../../domain/errors/invalid-coupon-data.error.js';
import { PROMOTION_ERROR_CODE } from '../../domain/errors/promotion-error-code.js';
import { sanitizePublicCouponRejectionReason } from '../../domain/policies/public-coupon-rejection.policy.js';
import { CouponValidationDomainService } from '../../domain/services/coupon-validation.domain-service.js';
import { CAMPAIGN_STATUS } from '../../domain/types/campaign-status.type.js';
import {
  ELIGIBILITY_REJECTION_REASON,
  type EligibilityRejectionReason,
} from '../../domain/types/eligibility-rejection-reason.type.js';
import {
  PROMOTION_FULFILLMENT_TYPE,
  type PromotionFulfillmentType,
} from '../../domain/types/fulfillment-channel.type.js';
import { PROMOTION_USAGE_ACTIVATION_CHANNEL } from '../../domain/types/promotion-usage-activation-channel.type.js';
import { SCHEDULE_STATUS } from '../../domain/types/schedule-status.type.js';
import { CouponCode } from '../../domain/value-objects/coupon-code.vo.js';
import { CouponValidationFailedError } from '../errors/coupon-validation-failed.error.js';
import { PromotionReadModelMapper } from '../mappers/promotion-read-model.mapper.js';
import {
  CAMPAIGN_REPOSITORY_PORT,
  type CampaignRepository,
} from '../ports/campaign.repository.port.js';
import {
  COUPON_USAGE_REPOSITORY_PORT,
  type CouponUsageRepository,
} from '../ports/coupon-usage.repository.port.js';
import {
  COUPON_REPOSITORY_PORT,
  type CouponRepository,
} from '../ports/coupon.repository.port.js';
import {
  PROMOTION_REPOSITORY_PORT,
  type PromotionRepository,
} from '../ports/promotion.repository.port.js';

const DEFAULT_RESERVATION_TTL_SECONDS = 900; // 15 minutes

@Injectable()
export class CouponUsageApplicationService
  implements PromotionCouponUsageService, PromotionUsageService
{
  private readonly couponValidation = new CouponValidationDomainService();

  constructor(
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(COUPON_USAGE_REPOSITORY_PORT)
    private readonly couponUsageRepository: CouponUsageRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async validateCouponCode(
    input: ValidateCouponCodeExtendedInput,
  ): Promise<ValidateCouponCodeExtendedResult> {
    const now = input.evaluatedAt ? new Date(input.evaluatedAt) : this.clock.now();
    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();
    const customerId = input.customerId?.trim() || null;
    const fulfillmentType: PromotionFulfillmentType =
      input.fulfillmentType ?? PROMOTION_FULFILLMENT_TYPE.UNSPECIFIED;

    let normalizedCode: string;
    try {
      normalizedCode = CouponCode.create(input.code).value;
    } catch {
      return this.buildValidationFailure(
        null,
        null,
        null,
        ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      );
    }

    const matchedCoupons = await this.couponRepository.findMatchingCodesForBranch({
      organizationId,
      branchId,
      normalizedCodes: [normalizedCode],
    });

    const coupon = matchedCoupons[0] ?? null;
    if (!coupon) {
      return this.buildValidationFailure(
        normalizedCode,
        null,
        null,
        ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      );
    }

    const promotion = await this.promotionRepository.findById(
      organizationId,
      coupon.promotionId,
    );

    if (!promotion || !promotion.supportsCoupon()) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        coupon.promotionId,
        ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      );
    }

    const [
      activeCouponTotals,
      customerCouponCounts,
      activePromoTotals,
      customerPromotionCounts,
      campaign,
    ] = await Promise.all([
      coupon.maxTotalUses !== null
        ? this.couponUsageRepository.countActiveTotalUsageForCoupons({
            organizationId,
            couponIds: [coupon.id],
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      customerId && coupon.maxUsesPerCustomer !== null
        ? this.couponUsageRepository.countActiveCustomerUsageForCoupons({
            organizationId,
            customerId,
            couponIds: [coupon.id],
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      promotion.maxTotalApplications !== null
        ? this.couponUsageRepository.countActiveTotalUsageForPromotions({
            organizationId,
            promotionIds: [promotion.id],
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      customerId && promotion.maxApplicationsPerCustomer !== null
        ? this.couponUsageRepository.countActiveCustomerUsageForPromotions({
            organizationId,
            customerId,
            promotionIds: [promotion.id],
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      promotion.campaignId !== null
        ? this.campaignRepository.findById(organizationId, promotion.campaignId)
        : Promise.resolve(null),
    ]);

    const couponResult = this.couponValidation.validate({
      coupon,
      organizationId,
      branchId,
      customerId,
      activeTotalUsageCount: activeCouponTotals.get(coupon.id) ?? 0,
      customerUsageCount: customerCouponCounts.get(coupon.id) ?? 0,
      now,
    });

    if (!couponResult.isValid) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        promotion.id,
        couponResult.reason,
      );
    }

    if (!promotion.isEnabled()) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        promotion.id,
        ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_ENABLED,
      );
    }

    const promoSchedule = promotion.deriveScheduleStatusAt(now);
    if (promoSchedule !== SCHEDULE_STATUS.ACTIVE) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        promotion.id,
        promoSchedule === SCHEDULE_STATUS.NOT_STARTED
          ? ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_YET_STARTED
          : ELIGIBILITY_REJECTION_REASON.PROMOTION_EXPIRED,
      );
    }

    if (!promotion.coversBranch(branchId)) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        promotion.id,
        ELIGIBILITY_REJECTION_REASON.PROMOTION_BRANCH_MISMATCH,
      );
    }

    if (promotion.campaignId !== null) {
      if (
        !campaign ||
        campaign.organizationId !== organizationId ||
        campaign.status !== CAMPAIGN_STATUS.ENABLED
      ) {
        return this.buildValidationFailure(
          normalizedCode,
          coupon.id,
          promotion.id,
          ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_ENABLED,
        );
      }

      const campaignSchedule = campaign.deriveScheduleStatusAt(now);
      if (campaignSchedule !== SCHEDULE_STATUS.ACTIVE) {
        return this.buildValidationFailure(
          normalizedCode,
          coupon.id,
          promotion.id,
          campaignSchedule === SCHEDULE_STATUS.NOT_STARTED
            ? ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_YET_STARTED
            : ELIGIBILITY_REJECTION_REASON.CAMPAIGN_EXPIRED,
        );
      }

      if (!campaign.coversBranch(branchId)) {
        return this.buildValidationFailure(
          normalizedCode,
          coupon.id,
          promotion.id,
          ELIGIBILITY_REJECTION_REASON.CAMPAIGN_BRANCH_MISMATCH,
        );
      }
    }

    const activePromoTotal = activePromoTotals.get(promotion.id) ?? 0;
    if (!promotion.hasAvailableTotalCapacity(activePromoTotal)) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        promotion.id,
        ELIGIBILITY_REJECTION_REASON.PROMOTION_USAGE_LIMIT_REACHED,
      );
    }

    if (promotion.maxApplicationsPerCustomer !== null) {
      if (!customerId) {
        return this.buildValidationFailure(
          normalizedCode,
          coupon.id,
          promotion.id,
          ELIGIBILITY_REJECTION_REASON.CUSTOMER_AUTHENTICATION_REQUIRED,
        );
      }

      const promoUsage = customerPromotionCounts.get(promotion.id) ?? 0;
      if (promoUsage >= promotion.maxApplicationsPerCustomer) {
        return this.buildValidationFailure(
          normalizedCode,
          coupon.id,
          promotion.id,
          ELIGIBILITY_REJECTION_REASON.PROMOTION_CUSTOMER_LIMIT_REACHED,
        );
      }
    }

    if (!promotion.eligibility.supportsFulfillmentType(fulfillmentType)) {
      return this.buildValidationFailure(
        normalizedCode,
        coupon.id,
        promotion.id,
        ELIGIBILITY_REJECTION_REASON.FULFILLMENT_TYPE_NOT_ELIGIBLE,
      );
    }

    const promotionSummary: PublicCouponPromotionSummary = {
      title: promotion.name,
      description: promotion.description,
      targetType: promotion.target.targetType,
      effectType: promotion.effect.effectType,
      percentageBps: promotion.effect.percentageBps,
      fixedAmountInToman: promotion.effect.fixedAmount?.amountInToman ?? null,
      applicationBasis: promotion.effect.applicationBasis,
      minOrderSubtotalInToman:
        promotion.eligibility.minOrderSubtotal?.amountInToman ?? null,
      minEligibleQuantity: promotion.eligibility.minEligibleQuantity,
      allowedFulfillmentTypes: promotion.eligibility.allowedFulfillmentTypes,
    };

    return {
      normalizedCode,
      isValid: true,
      couponId: coupon.id,
      promotionId: promotion.id,
      rejectionReason: null,
      publicRejectionReason: null,
      promotionSummary,
    };
  }

  private buildValidationFailure(
    normalizedCode: string | null,
    couponId: string | null,
    promotionId: string | null,
    reason: EligibilityRejectionReason,
  ): ValidateCouponCodeExtendedResult {
    const publicReason = sanitizePublicCouponRejectionReason(reason);
    const hideCodeAndIds = publicReason === 'COUPON_NOT_APPLICABLE';
    return {
      normalizedCode: hideCodeAndIds ? null : normalizedCode,
      isValid: false,
      couponId: hideCodeAndIds ? null : couponId,
      promotionId: hideCodeAndIds ? null : promotionId,
      rejectionReason: reason,
      publicRejectionReason: publicReason,
      promotionSummary: null,
    };
  }

  async reservePromotionUsages(
    input: ReservePromotionUsagesContractInput,
  ): Promise<ReservePromotionUsagesContractResult> {
    if (input.applications.length === 0) {
      return { promotionUsages: [], couponUsages: [] };
    }

    const now = input.now ? new Date(input.now) : this.clock.now();
    const ttlSeconds = input.ttlSeconds ?? DEFAULT_RESERVATION_TTL_SECONDS;
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds <= 0) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        'Reservation TTL must be a positive safe integer.',
      );
    }

    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();
    const customerId = input.customerId?.trim() || null;

    const result = await this.couponUsageRepository.reserveUsagesAtomically({
      organizationId,
      branchId,
      customerId,
      reservationKey: input.reservationKey.trim(),
      referenceType: input.referenceType.trim(),
      referenceId: input.referenceId?.trim() || null,
      applications: input.applications.map((app) => ({
        promotionId: app.promotionId.trim(),
        activationChannel: app.activationChannel,
        normalizedCouponCode:
          app.activationChannel === PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON &&
          app.couponCode
            ? CouponCode.create(app.couponCode).value
            : null,
        discountAmountInToman: app.discountAmountInToman ?? null,
      })),
      expiresAt,
      now,
    });

    const coupons = await Promise.all(
      [...new Set(result.couponUsages.map((u) => u.couponId))].map((id) =>
        this.couponRepository.findById(organizationId, id),
      ),
    );
    const codeByCouponId = new Map(
      coupons.filter((c) => c !== null).map((c) => [c.id, c.code.value]),
    );

    for (const usage of result.promotionUsages) {
      this.logger.info('Promotion usage reserved', {
        event: 'promotion.usage.reserved',
        context: 'promotion',
        organizationId,
        branchId,
        promotionUsageId: usage.id,
        promotionId: usage.promotionId,
        activationChannel: usage.activationChannel,
        couponId: usage.couponId,
        reservationKey: usage.reservationKey,
      });
    }

    return {
      promotionUsages: result.promotionUsages.map((u) =>
        PromotionReadModelMapper.toReservedPromotionUsageContractView(u),
      ),
      couponUsages: result.couponUsages.map((u) =>
        PromotionReadModelMapper.toReservedCouponUsageContractView(
          u,
          codeByCouponId.get(u.couponId) ?? '',
        ),
      ),
    };
  }

  async reserveCouponUsages(
    input: ReserveCouponUsagesContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]> {
    if (input.couponCodes.length === 0) {
      return [];
    }

    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();
    const normalizedUniqueCodes: string[] = [];
    const seenCodes = new Set<string>();
    for (const rawCode of input.couponCodes) {
      const normalized = CouponCode.create(rawCode).value;
      if (!seenCodes.has(normalized)) {
        seenCodes.add(normalized);
        normalizedUniqueCodes.push(normalized);
      }
    }

    const matchedCoupons = await this.couponRepository.findMatchingCodesForBranch({
      organizationId,
      branchId,
      normalizedCodes: normalizedUniqueCodes,
    });
    const couponByCode = new Map<string, (typeof matchedCoupons)[number]>();
    for (const coupon of matchedCoupons) {
      const existing = couponByCode.get(coupon.code.value);
      if (!existing || coupon.branchId !== null) {
        couponByCode.set(coupon.code.value, coupon);
      }
    }

    const seenPromotionIds = new Set<string>();
    const applications = normalizedUniqueCodes.map((code) => {
      const coupon = couponByCode.get(code);
      if (!coupon) {
        throw new CouponValidationFailedError(
          code,
          ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
        );
      }
      if (seenPromotionIds.has(coupon.promotionId)) {
        throw new CouponValidationFailedError(
          code,
          ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
        );
      }
      seenPromotionIds.add(coupon.promotionId);
      return {
        promotionId: coupon.promotionId,
        activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON,
        normalizedCouponCode: code,
        couponCode: code,
      };
    });

    const result = await this.reservePromotionUsages({
      organizationId,
      branchId,
      customerId: input.customerId,
      reservationKey: input.reservationKey,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      applications,
      ttlSeconds: input.ttlSeconds,
      now: input.now,
    });

    return result.couponUsages;
  }

  async confirmRedemptions(
    input: ConfirmPromotionRedemptionsContractInput,
  ): Promise<ReservePromotionUsagesContractResult> {
    const now = input.now ? new Date(input.now) : this.clock.now();
    const organizationId = input.organizationId.trim();
    const result = await this.couponUsageRepository.confirmAllRedemptionsAtomically(
      {
        organizationId,
        reservationKey: input.reservationKey.trim(),
        customerId: input.customerId,
        referenceId: input.referenceId?.trim() || null,
        discountAmountsByPromotionId: input.discountAmountsByPromotionId,
        discountAmountsByCouponId: input.discountAmountsByCouponId,
        now,
      },
    );

    const coupons = await Promise.all(
      [...new Set(result.couponUsages.map((u) => u.couponId))].map((id) =>
        this.couponRepository.findById(organizationId, id),
      ),
    );
    const codeByCouponId = new Map(
      coupons.filter((c) => c !== null).map((c) => [c.id, c.code.value]),
    );

    for (const usage of result.promotionUsages) {
      this.logger.info('Promotion redemption confirmed', {
        event: 'promotion.usage.redeemed',
        context: 'promotion',
        organizationId: usage.organizationId,
        branchId: usage.branchId,
        promotionUsageId: usage.id,
        promotionId: usage.promotionId,
        activationChannel: usage.activationChannel,
        couponId: usage.couponId,
        reservationKey: usage.reservationKey,
      });
    }

    return {
      promotionUsages: result.promotionUsages.map((u) =>
        PromotionReadModelMapper.toReservedPromotionUsageContractView(u),
      ),
      couponUsages: result.couponUsages.map((u) =>
        PromotionReadModelMapper.toReservedCouponUsageContractView(
          u,
          codeByCouponId.get(u.couponId) ?? '',
        ),
      ),
    };
  }

  async confirmCouponRedemptions(
    input: ConfirmCouponRedemptionsContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]> {
    const result = await this.confirmRedemptions({
      organizationId: input.organizationId,
      reservationKey: input.reservationKey,
      referenceId: input.referenceId,
      discountAmountsByCouponId: input.discountAmountsByCouponId,
      now: input.now,
    });
    return result.couponUsages;
  }

  async releaseReservations(
    input: ReleasePromotionReservationsContractInput,
  ): Promise<ReleasePromotionReservationsContractResult> {
    const now = input.now ? new Date(input.now) : this.clock.now();
    const organizationId = input.organizationId.trim();
    const result =
      await this.couponUsageRepository.releaseAllReservationsAtomically({
        organizationId,
        reservationKey: input.reservationKey.trim(),
        customerId: input.customerId,
        reason: input.reason ?? null,
        now,
      });

    const coupons = await Promise.all(
      [...new Set(result.couponUsages.map((u) => u.couponId))].map((id) =>
        this.couponRepository.findById(organizationId, id),
      ),
    );
    const codeByCouponId = new Map(
      coupons.filter((c) => c !== null).map((c) => [c.id, c.code.value]),
    );

    for (const usage of result.promotionUsages) {
      this.logger.info('Promotion reservation released', {
        event: 'promotion.usage.released',
        context: 'promotion',
        organizationId: usage.organizationId,
        branchId: usage.branchId,
        promotionUsageId: usage.id,
        promotionId: usage.promotionId,
        couponId: usage.couponId,
        reservationKey: usage.reservationKey,
        status: usage.status,
        reason: usage.releaseReason,
      });
    }

    return {
      promotionUsages: result.promotionUsages.map((u) =>
        PromotionReadModelMapper.toReservedPromotionUsageContractView(u),
      ),
      couponUsages: result.couponUsages.map((u) =>
        PromotionReadModelMapper.toReservedCouponUsageContractView(
          u,
          codeByCouponId.get(u.couponId) ?? '',
        ),
      ),
    };
  }

  async releaseCouponReservations(
    input: ReleaseCouponReservationsContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]> {
    const result = await this.releaseReservations({
      organizationId: input.organizationId,
      reservationKey: input.reservationKey,
      reason: input.reason,
      now: input.now,
    });
    return result.couponUsages;
  }

  async expireStaleReservationsBatch(input?: {
    readonly now?: Date;
    readonly batchSize?: number;
  }): Promise<number> {
    const now = input?.now ? new Date(input.now) : this.clock.now();
    return this.couponUsageRepository.expireStaleReservations(
      now,
      input?.batchSize,
    );
  }

  async expireStaleReservations(now: Date = this.clock.now()): Promise<number> {
    return this.couponUsageRepository.expireStaleReservations(now);
  }
}
