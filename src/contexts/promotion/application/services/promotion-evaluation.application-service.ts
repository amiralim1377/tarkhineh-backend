import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import type {
  CouponEvaluationOutcomeView,
  EvaluatePromotionsContractInput,
  EvaluatePromotionsContractResult,
  PromotionDiscountInstruction,
  PromotionEvaluationService,
  RejectedPromotionDiagnosticView,
} from '../../contracts/promotion-evaluation.contract.js';
import type { Coupon } from '../../domain/entities/coupon.entity.js';
import type { Promotion } from '../../domain/entities/promotion.entity.js';
import {
  PromotionEligibilityDomainService,
  type EvaluablePurchaseLine,
  type SubmittedCouponCandidate,
} from '../../domain/services/promotion-eligibility.domain-service.js';
import { PromotionStackingDomainService } from '../../domain/services/promotion-stacking.domain-service.js';
import { CouponCode } from '../../domain/value-objects/coupon-code.vo.js';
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
  PROMOTION_MENU_READ_PORT,
  type PromotionMenuBranchItemCategories,
  type PromotionMenuReadPort,
} from '../ports/promotion-menu-read.port.js';
import {
  PROMOTION_REPOSITORY_PORT,
  type PromotionRepository,
} from '../ports/promotion.repository.port.js';

@Injectable()
export class PromotionEvaluationApplicationService
  implements PromotionEvaluationService
{
  private readonly eligibilityService = new PromotionEligibilityDomainService();
  private readonly stackingService = new PromotionStackingDomainService();

  constructor(
    @Inject(PROMOTION_REPOSITORY_PORT)
    private readonly promotionRepository: PromotionRepository,
    @Inject(CAMPAIGN_REPOSITORY_PORT)
    private readonly campaignRepository: CampaignRepository,
    @Inject(COUPON_REPOSITORY_PORT)
    private readonly couponRepository: CouponRepository,
    @Inject(COUPON_USAGE_REPOSITORY_PORT)
    private readonly couponUsageRepository: CouponUsageRepository,
    @Inject(PROMOTION_MENU_READ_PORT)
    private readonly menuReadPort: PromotionMenuReadPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async evaluatePromotions(
    input: EvaluatePromotionsContractInput,
  ): Promise<EvaluatePromotionsContractResult> {
    const now = input.evaluatedAt ? new Date(input.evaluatedAt) : this.clock.now();
    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();
    const customerId = input.customerId?.trim() || null;

    const orderableBranchMenuItemIds = input.lines
      .filter((line) => line.isOrderable)
      .map((line) => line.branchMenuItemId);

    if (orderableBranchMenuItemIds.length === 0 && !input.couponCodes?.length) {
      return {
        evaluatedAt: now,
        instructions: [],
        couponOutcomes: [],
        rejectedCandidates: [],
      };
    }

    const rawCouponCodes = input.couponCodes ?? [];
    const normalizedByRaw = new Map<string, string | null>();
    const validNormalizedCodes: string[] = [];
    const seenCodes = new Set<string>();

    for (const rawCode of rawCouponCodes) {
      try {
        const normalized = CouponCode.create(rawCode).value;
        normalizedByRaw.set(rawCode, normalized);
        if (!seenCodes.has(normalized)) {
          seenCodes.add(normalized);
          validNormalizedCodes.push(normalized);
        }
      } catch {
        normalizedByRaw.set(rawCode, null);
      }
    }

    const [automaticPromotions, matchedCoupons, categoryLookup] =
      await Promise.all([
        orderableBranchMenuItemIds.length > 0
          ? this.promotionRepository.findActiveAutomaticCandidatesForBranch({
              organizationId,
              branchId,
              now,
            })
          : Promise.resolve([]),
        validNormalizedCodes.length > 0
          ? this.couponRepository.findMatchingCodesForBranch({
              organizationId,
              branchId,
              normalizedCodes: validNormalizedCodes,
            })
          : Promise.resolve([]),
        orderableBranchMenuItemIds.length > 0
          ? this.menuReadPort.findBranchMenuItemCategories(
              branchId,
              orderableBranchMenuItemIds,
            )
          : Promise.resolve(
              new Map<string, PromotionMenuBranchItemCategories>(),
            ),
      ]);

    const couponsByNormalizedCode = new Map<string, Coupon>();
    for (const coupon of matchedCoupons) {
      // Branch-specific coupon takes precedence if both somehow appeared (prevented by DB constraints)
      const existing = couponsByNormalizedCode.get(coupon.code.value);
      if (!existing || coupon.branchId !== null) {
        couponsByNormalizedCode.set(coupon.code.value, coupon);
      }
    }

    const couponPromotionIds = [
      ...new Set(matchedCoupons.map((c) => c.promotionId)),
    ];
    const couponPromotionsById =
      couponPromotionIds.length > 0
        ? await this.promotionRepository.findByIds(
            organizationId,
            couponPromotionIds,
          )
        : new Map<string, Promotion>();

    const allCandidatePromotions = new Map<string, Promotion>();
    for (const promo of automaticPromotions) {
      allCandidatePromotions.set(promo.id, promo);
    }
    for (const promo of couponPromotionsById.values()) {
      allCandidatePromotions.set(promo.id, promo);
    }

    const campaignIds = [
      ...new Set(
        [...allCandidatePromotions.values()]
          .map((promo) => promo.campaignId)
          .filter((id): id is string => id !== null),
      ),
    ];

    const limitedTotalCouponIds = matchedCoupons
      .filter((c) => c.maxTotalUses !== null)
      .map((c) => c.id);
    const limitedCouponIds = matchedCoupons
      .filter((c) => c.maxUsesPerCustomer !== null)
      .map((c) => c.id);
    const limitedTotalPromotionIds = [...allCandidatePromotions.values()]
      .filter((p) => p.maxTotalApplications !== null)
      .map((p) => p.id);
    const limitedPromotionIds = [...allCandidatePromotions.values()]
      .filter((p) => p.maxApplicationsPerCustomer !== null)
      .map((p) => p.id);

    const [
      campaignsById,
      activeTotalCouponUsageCounts,
      customerCouponUsageCounts,
      activeTotalPromotionUsageCounts,
      customerPromotionUsageCounts,
    ] = await Promise.all([
      campaignIds.length > 0
        ? this.campaignRepository.findByIds(organizationId, campaignIds)
        : Promise.resolve(new Map()),
      limitedTotalCouponIds.length > 0
        ? this.couponUsageRepository.countActiveTotalUsageForCoupons({
            organizationId,
            couponIds: limitedTotalCouponIds,
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      customerId && limitedCouponIds.length > 0
        ? this.couponUsageRepository.countActiveCustomerUsageForCoupons({
            organizationId,
            customerId,
            couponIds: limitedCouponIds,
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      limitedTotalPromotionIds.length > 0
        ? this.couponUsageRepository.countActiveTotalUsageForPromotions({
            organizationId,
            promotionIds: limitedTotalPromotionIds,
            now,
          })
        : Promise.resolve(new Map<string, number>()),
      customerId && limitedPromotionIds.length > 0
        ? this.couponUsageRepository.countActiveCustomerUsageForPromotions({
            organizationId,
            customerId,
            promotionIds: limitedPromotionIds,
            now,
          })
        : Promise.resolve(new Map<string, number>()),
    ]);

    const submittedCoupons: SubmittedCouponCandidate[] = rawCouponCodes.map(
      (rawCode) => {
        const normalizedCode = normalizedByRaw.get(rawCode) ?? null;
        const coupon =
          normalizedCode !== null
            ? (couponsByNormalizedCode.get(normalizedCode) ?? null)
            : null;
        const promotion = coupon
          ? (allCandidatePromotions.get(coupon.promotionId) ?? null)
          : null;

        return {
          submittedCode: rawCode,
          normalizedCode,
          coupon,
          promotion,
          activeTotalCouponUsageCount: coupon
            ? (activeTotalCouponUsageCounts.get(coupon.id) ?? 0)
            : 0,
          customerCouponUsageCount: coupon
            ? (customerCouponUsageCounts.get(coupon.id) ?? 0)
            : 0,
          customerPromotionUsageCount: promotion
            ? (customerPromotionUsageCounts.get(promotion.id) ?? 0)
            : 0,
        };
      },
    );

    const evaluableLines: EvaluablePurchaseLine[] = input.lines.map((line) => {
      const catInfo = categoryLookup.get(line.branchMenuItemId);
      return {
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId ?? catInfo?.menuItemId ?? null,
        quantity: line.quantity,
        isOrderable: line.isOrderable,
        branchMenuCategoryIds: catInfo?.branchMenuCategoryIds ?? [],
        menuCategoryIds: catInfo?.menuCategoryIds ?? [],
      };
    });

    const eligibilityResult = this.eligibilityService.evaluate({
      organizationId,
      branchId,
      fulfillmentType: input.fulfillmentType,
      customerId,
      itemsSubtotalInToman: input.itemsSubtotalInToman,
      lines: evaluableLines,
      automaticPromotions,
      submittedCoupons,
      campaignsById,
      activeTotalPromotionUsageCounts,
      customerPromotionUsageCounts,
      now,
    });

    const stackingResult = this.stackingService.resolve(
      eligibilityResult.eligibleCandidates,
    );

    const stackingRejectionsByPromoId = new Map(
      stackingResult.rejectedCandidates.map((r) => [r.promotionId, r]),
    );

    const finalCouponOutcomes: CouponEvaluationOutcomeView[] =
      eligibilityResult.couponOutcomes.map((outcome) => {
        if (
          outcome.applied &&
          outcome.promotionId !== null &&
          stackingRejectionsByPromoId.has(outcome.promotionId)
        ) {
          const stackingRejection = stackingRejectionsByPromoId.get(
            outcome.promotionId,
          )!;
          return {
            ...outcome,
            applied: false,
            rejectionReason: stackingRejection.reason,
          };
        }
        return outcome;
      });

    const instructions: PromotionDiscountInstruction[] =
      stackingResult.selectedCandidates.map((candidate) => ({
        promotionId: candidate.promotion.id,
        promotionName: candidate.promotion.name,
        promotionVersion: candidate.promotion.version,
        campaignId: candidate.campaign?.id ?? null,
        campaignName: candidate.campaign?.name ?? null,
        activationChannel: candidate.activationChannel,
        couponId: candidate.coupon?.id ?? null,
        couponCode: candidate.coupon?.code.value ?? null,
        targetType: candidate.promotion.target.targetType,
        eligibleBranchMenuItemIds: candidate.eligibleBranchMenuItemIds,
        effectType: candidate.promotion.effect.effectType,
        percentageBps: candidate.promotion.effect.percentageBps,
        fixedAmountInToman:
          candidate.promotion.effect.fixedAmount?.amountInToman ?? null,
        applicationBasis: candidate.promotion.effect.applicationBasis,
        maxDiscountAmountInToman:
          candidate.promotion.effect.maxDiscountAmount?.amountInToman ?? null,
        priority: candidate.promotion.stacking.priority,
        stackingMode: candidate.promotion.stacking.stackingMode,
        exclusivityGroup: candidate.promotion.stacking.exclusivityGroup,
      }));

    const rejectedCandidates: RejectedPromotionDiagnosticView[] = [
      ...eligibilityResult.rejectedCandidates,
      ...stackingResult.rejectedCandidates,
    ];

    return {
      evaluatedAt: now,
      instructions: Object.freeze(instructions),
      couponOutcomes: Object.freeze(finalCouponOutcomes),
      rejectedCandidates: Object.freeze(rejectedCandidates),
    };
  }
}
