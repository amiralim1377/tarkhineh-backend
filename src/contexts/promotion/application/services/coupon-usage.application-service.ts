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
  ValidateCouponCodeContractInput,
  ValidateCouponCodeContractResult,
} from '../../contracts/coupon-usage.contract.js';
import { CAMPAIGN_STATUS } from '../../domain/types/campaign-status.type.js';
import { ELIGIBILITY_REJECTION_REASON } from '../../domain/types/eligibility-rejection-reason.type.js';
import { SCHEDULE_STATUS } from '../../domain/types/schedule-status.type.js';
import { CouponValidationDomainService } from '../../domain/services/coupon-validation.domain-service.js';
import { CouponCode } from '../../domain/value-objects/coupon-code.vo.js';
import { CouponValidationFailedError } from '../errors/coupon-validation-failed.error.js';
import { InvalidCouponDataError } from '../../domain/errors/invalid-coupon-data.error.js';
import { PROMOTION_ERROR_CODE } from '../../domain/errors/promotion-error-code.js';
import { PromotionReadModelMapper } from '../mappers/promotion-read-model.mapper.js';
import {
  CAMPAIGN_REPOSITORY_PORT,
  type CampaignRepository,
} from '../ports/campaign.repository.port.js';
import {
  COUPON_USAGE_REPOSITORY_PORT,
  type CouponUsageRepository,
  type ReserveCouponTransactionItem,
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
  implements PromotionCouponUsageService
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
    input: ValidateCouponCodeContractInput,
  ): Promise<ValidateCouponCodeContractResult> {
    const now = input.evaluatedAt ? new Date(input.evaluatedAt) : this.clock.now();
    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();
    const customerId = input.customerId?.trim() || null;

    let normalizedCode: string;
    try {
      normalizedCode = CouponCode.create(input.code).value;
    } catch {
      return {
        normalizedCode: null,
        isValid: false,
        couponId: null,
        promotionId: null,
        rejectionReason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      };
    }

    const matchedCoupons = await this.couponRepository.findMatchingCodesForBranch({
      organizationId,
      branchId,
      normalizedCodes: [normalizedCode],
    });

    const coupon = matchedCoupons[0] ?? null;
    if (!coupon) {
      return {
        normalizedCode,
        isValid: false,
        couponId: null,
        promotionId: null,
        rejectionReason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      };
    }

    const promotion = await this.promotionRepository.findById(
      organizationId,
      coupon.promotionId,
    );

    if (!promotion || !promotion.supportsCoupon()) {
      return {
        normalizedCode,
        isValid: false,
        couponId: coupon.id,
        promotionId: coupon.promotionId,
        rejectionReason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      };
    }

    const [customerCouponCounts, customerPromotionCounts, campaign] =
      await Promise.all([
        customerId && coupon.maxUsesPerCustomer !== null
          ? this.couponUsageRepository.countActiveCustomerUsageForCoupons({
              organizationId,
              customerId,
              couponIds: [coupon.id],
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
          ? this.campaignRepository.findById(
              organizationId,
              promotion.campaignId,
            )
          : Promise.resolve(null),
      ]);

    const couponResult = this.couponValidation.validate({
      coupon,
      organizationId,
      branchId,
      customerId,
      customerUsageCount: customerCouponCounts.get(coupon.id) ?? 0,
      now,
    });

    if (!couponResult.isValid) {
      return {
        normalizedCode,
        isValid: false,
        couponId: coupon.id,
        promotionId: promotion.id,
        rejectionReason: couponResult.reason,
      };
    }

    if (!promotion.isEnabled()) {
      return {
        normalizedCode,
        isValid: false,
        couponId: coupon.id,
        promotionId: promotion.id,
        rejectionReason: ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_ENABLED,
      };
    }

    const promoSchedule = promotion.deriveScheduleStatusAt(now);
    if (promoSchedule !== SCHEDULE_STATUS.ACTIVE) {
      return {
        normalizedCode,
        isValid: false,
        couponId: coupon.id,
        promotionId: promotion.id,
        rejectionReason:
          promoSchedule === SCHEDULE_STATUS.NOT_STARTED
            ? ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_YET_STARTED
            : ELIGIBILITY_REJECTION_REASON.PROMOTION_EXPIRED,
      };
    }

    if (!promotion.coversBranch(branchId)) {
      return {
        normalizedCode,
        isValid: false,
        couponId: coupon.id,
        promotionId: promotion.id,
        rejectionReason: ELIGIBILITY_REJECTION_REASON.PROMOTION_BRANCH_MISMATCH,
      };
    }

    if (!promotion.hasAvailableTotalCapacity()) {
      return {
        normalizedCode,
        isValid: false,
        couponId: coupon.id,
        promotionId: promotion.id,
        rejectionReason:
          ELIGIBILITY_REJECTION_REASON.PROMOTION_USAGE_LIMIT_REACHED,
      };
    }

    if (promotion.maxApplicationsPerCustomer !== null) {
      if (!customerId) {
        return {
          normalizedCode,
          isValid: false,
          couponId: coupon.id,
          promotionId: promotion.id,
          rejectionReason:
            ELIGIBILITY_REJECTION_REASON.CUSTOMER_AUTHENTICATION_REQUIRED,
        };
      }

      const promoUsage = customerPromotionCounts.get(promotion.id) ?? 0;
      if (promoUsage >= promotion.maxApplicationsPerCustomer) {
        return {
          normalizedCode,
          isValid: false,
          couponId: coupon.id,
          promotionId: promotion.id,
          rejectionReason:
            ELIGIBILITY_REJECTION_REASON.PROMOTION_CUSTOMER_LIMIT_REACHED,
        };
      }
    }

    if (promotion.campaignId !== null) {
      if (
        !campaign ||
        campaign.organizationId !== organizationId ||
        campaign.status !== CAMPAIGN_STATUS.ENABLED
      ) {
        return {
          normalizedCode,
          isValid: false,
          couponId: coupon.id,
          promotionId: promotion.id,
          rejectionReason: ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_ENABLED,
        };
      }

      const campaignSchedule = campaign.deriveScheduleStatusAt(now);
      if (campaignSchedule !== SCHEDULE_STATUS.ACTIVE) {
        return {
          normalizedCode,
          isValid: false,
          couponId: coupon.id,
          promotionId: promotion.id,
          rejectionReason:
            campaignSchedule === SCHEDULE_STATUS.NOT_STARTED
              ? ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_YET_STARTED
              : ELIGIBILITY_REJECTION_REASON.CAMPAIGN_EXPIRED,
        };
      }

      if (!campaign.coversBranch(branchId)) {
        return {
          normalizedCode,
          isValid: false,
          couponId: coupon.id,
          promotionId: promotion.id,
          rejectionReason:
            ELIGIBILITY_REJECTION_REASON.CAMPAIGN_BRANCH_MISMATCH,
        };
      }
    }

    return {
      normalizedCode,
      isValid: true,
      couponId: coupon.id,
      promotionId: promotion.id,
      rejectionReason: null,
    };
  }

  async reserveCouponUsages(
    input: ReserveCouponUsagesContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]> {
    if (input.couponCodes.length === 0) {
      return [];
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

    const couponsByCode = new Map(
      matchedCoupons.map((coupon) => [coupon.code.value, coupon]),
    );

    const transactionItems: ReserveCouponTransactionItem[] = [];
    const codeByCouponId = new Map<string, string>();
    const seenPromotionIds = new Set<string>();

    for (const code of normalizedUniqueCodes) {
      const validation = await this.validateCouponCode({
        organizationId,
        branchId,
        code,
        customerId,
        evaluatedAt: now,
      });

      if (!validation.isValid || !validation.couponId || !validation.promotionId) {
        throw new CouponValidationFailedError(
          code,
          validation.rejectionReason ??
            ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
        );
      }

      if (seenPromotionIds.has(validation.promotionId)) {
        throw new CouponValidationFailedError(
          code,
          ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
        );
      }
      seenPromotionIds.add(validation.promotionId);

      const coupon = couponsByCode.get(code)!;
      codeByCouponId.set(coupon.id, coupon.code.value);

      transactionItems.push({
        couponId: coupon.id,
        promotionId: coupon.promotionId,
        branchId,
        customerId,
        reservationKey: input.reservationKey.trim(),
        referenceType: input.referenceType.trim(),
        referenceId: input.referenceId?.trim() || null,
        expiresAt,
      });
    }

    const usages = await this.couponUsageRepository.reserveCouponsAtomically({
      organizationId,
      items: transactionItems,
      now,
    });

    for (const usage of usages) {
      this.logger.info('Coupon usage reserved', {
        event: 'promotion.coupon.reserved',
        context: 'promotion',
        organizationId,
        branchId,
        couponId: usage.couponId,
        promotionId: usage.promotionId,
        couponUsageId: usage.id,
        reservationKey: usage.reservationKey,
      });
    }

    return usages.map((usage) =>
      PromotionReadModelMapper.toReservedCouponUsageContractView(
        usage,
        codeByCouponId.get(usage.couponId) ?? '',
      ),
    );
  }

  async confirmCouponRedemptions(
    input: ConfirmCouponRedemptionsContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]> {
    const now = input.now ? new Date(input.now) : this.clock.now();
    const usages = await this.couponUsageRepository.confirmRedemptionsAtomically({
      organizationId: input.organizationId.trim(),
      reservationKey: input.reservationKey.trim(),
      referenceId: input.referenceId?.trim() || null,
      discountAmountsByCouponId: input.discountAmountsByCouponId,
      now,
    });

    const coupons = await Promise.all(
      [...new Set(usages.map((u) => u.couponId))].map((couponId) =>
        this.couponRepository.findById(input.organizationId.trim(), couponId),
      ),
    );
    const codeByCouponId = new Map(
      coupons.filter((c) => c !== null).map((c) => [c.id, c.code.value]),
    );

    for (const usage of usages) {
      this.logger.info('Coupon redemption confirmed', {
        event: 'promotion.coupon.redeemed',
        context: 'promotion',
        organizationId: usage.organizationId,
        branchId: usage.branchId,
        couponId: usage.couponId,
        promotionId: usage.promotionId,
        couponUsageId: usage.id,
        reservationKey: usage.reservationKey,
      });
    }

    return usages.map((usage) =>
      PromotionReadModelMapper.toReservedCouponUsageContractView(
        usage,
        codeByCouponId.get(usage.couponId) ?? '',
      ),
    );
  }

  async releaseCouponReservations(
    input: ReleaseCouponReservationsContractInput,
  ): Promise<readonly ReservedCouponUsageContractView[]> {
    const now = input.now ? new Date(input.now) : this.clock.now();
    const usages = await this.couponUsageRepository.releaseReservationsAtomically({
      organizationId: input.organizationId.trim(),
      reservationKey: input.reservationKey.trim(),
      reason: input.reason ?? null,
      now,
    });

    const coupons = await Promise.all(
      [...new Set(usages.map((u) => u.couponId))].map((couponId) =>
        this.couponRepository.findById(input.organizationId.trim(), couponId),
      ),
    );
    const codeByCouponId = new Map(
      coupons.filter((c) => c !== null).map((c) => [c.id, c.code.value]),
    );

    for (const usage of usages) {
      this.logger.info('Coupon reservation released', {
        event: 'promotion.coupon.reservation_released',
        context: 'promotion',
        organizationId: usage.organizationId,
        branchId: usage.branchId,
        couponId: usage.couponId,
        promotionId: usage.promotionId,
        couponUsageId: usage.id,
        reservationKey: usage.reservationKey,
        reason: usage.releaseReason,
      });
    }

    return usages.map((usage) =>
      PromotionReadModelMapper.toReservedCouponUsageContractView(
        usage,
        codeByCouponId.get(usage.couponId) ?? '',
      ),
    );
  }

  async expireStaleReservations(now: Date = this.clock.now()): Promise<number> {
    return this.couponUsageRepository.expireStaleReservations(now);
  }
}
