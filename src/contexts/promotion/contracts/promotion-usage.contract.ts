import type { CouponUsageStatus } from '../domain/types/coupon-usage-status.type.js';
import type { DiscountEffectType } from '../domain/types/discount-effect-type.type.js';
import type { DiscountTargetType } from '../domain/types/discount-target-type.type.js';
import type { EligibilityRejectionReason } from '../domain/types/eligibility-rejection-reason.type.js';
import type { FixedDiscountApplicationBasis } from '../domain/types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../domain/types/fulfillment-channel.type.js';
import type { PromotionUsageActivationChannel } from '../domain/types/promotion-usage-activation-channel.type.js';
import type { PublicCouponRejectionReason } from '../domain/policies/public-coupon-rejection.policy.js';
import type { ReservedCouponUsageContractView } from './coupon-usage.contract.js';

export const PROMOTION_USAGE_SERVICE = Symbol('PROMOTION_USAGE_SERVICE');

export interface PublicCouponPromotionSummary {
  readonly title: string;
  readonly description: string | null;
  readonly targetType: DiscountTargetType;
  readonly effectType: DiscountEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: FixedDiscountApplicationBasis | null;
  readonly minOrderSubtotalInToman: number | null;
  readonly minEligibleQuantity: number | null;
  readonly allowedFulfillmentTypes: readonly PromotionFulfillmentType[] | null;
}

export interface ValidateCouponCodeExtendedInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly code: string;
  readonly fulfillmentType?: PromotionFulfillmentType;
  readonly customerId: string | null;
  readonly evaluatedAt?: Date;
}

export interface ValidateCouponCodeExtendedResult {
  readonly normalizedCode: string | null;
  readonly isValid: boolean;
  readonly couponId: string | null;
  readonly promotionId: string | null;
  readonly rejectionReason: EligibilityRejectionReason | null;
  readonly publicRejectionReason: PublicCouponRejectionReason | null;
  readonly promotionSummary: PublicCouponPromotionSummary | null;
}

export interface ReservePromotionApplicationInput {
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly couponCode?: string | null;
  readonly discountAmountInToman?: number | null;
}

export interface ReservePromotionUsagesContractInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId?: string | null;
  readonly applications: readonly ReservePromotionApplicationInput[];
  readonly ttlSeconds?: number;
  readonly now?: Date;
}

export interface ReservedPromotionUsageContractView {
  readonly usageId: string;
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly couponId: string | null;
  readonly status: CouponUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
}

export interface ReservePromotionUsagesContractResult {
  readonly promotionUsages: readonly ReservedPromotionUsageContractView[];
  readonly couponUsages: readonly ReservedCouponUsageContractView[];
}

export interface ConfirmPromotionRedemptionsContractInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly customerId?: string | null;
  readonly referenceId?: string | null;
  readonly discountAmountsByPromotionId?: Readonly<Record<string, number>>;
  readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
  readonly now?: Date;
}

export interface ReleasePromotionReservationsContractInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly customerId?: string | null;
  readonly reason?: string | null;
  readonly now?: Date;
}

export interface ReleasePromotionReservationsContractResult {
  readonly promotionUsages: readonly ReservedPromotionUsageContractView[];
  readonly couponUsages: readonly ReservedCouponUsageContractView[];
}

export interface PromotionUsageService {
  validateCouponCode(
    input: ValidateCouponCodeExtendedInput,
  ): Promise<ValidateCouponCodeExtendedResult>;

  reservePromotionUsages(
    input: ReservePromotionUsagesContractInput,
  ): Promise<ReservePromotionUsagesContractResult>;

  confirmRedemptions(
    input: ConfirmPromotionRedemptionsContractInput,
  ): Promise<ReservePromotionUsagesContractResult>;

  releaseReservations(
    input: ReleasePromotionReservationsContractInput,
  ): Promise<ReleasePromotionReservationsContractResult>;

  expireStaleReservationsBatch(input?: {
    readonly now?: Date;
    readonly batchSize?: number;
  }): Promise<number>;
}
