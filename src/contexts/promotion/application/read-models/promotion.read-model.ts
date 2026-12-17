import type { PromotionActivationMode } from '../../domain/types/activation-mode.type.js';
import type { DiscountEffectType } from '../../domain/types/discount-effect-type.type.js';
import type { DiscountTargetReferenceType } from '../../domain/types/discount-target-reference-type.type.js';
import type { DiscountTargetType } from '../../domain/types/discount-target-type.type.js';
import type { ExecutionScopeType } from '../../domain/types/execution-scope-type.type.js';
import type { FixedDiscountApplicationBasis } from '../../domain/types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../../domain/types/fulfillment-channel.type.js';
import type { PromotionOwnerType } from '../../domain/types/owner-type.type.js';
import type { PromotionStatus } from '../../domain/types/promotion-status.type.js';
import type { ScheduleStatus } from '../../domain/types/schedule-status.type.js';
import type { StackingMode } from '../../domain/types/stacking-mode.type.js';

export interface PromotionTargetReferenceReadModel {
  readonly referenceType: DiscountTargetReferenceType;
  readonly referenceId: string;
}

export interface PromotionReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly campaignId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: PromotionStatus;
  readonly scheduleStatus: ScheduleStatus;
  readonly isOperational: boolean;
  readonly activationMode: PromotionActivationMode;
  readonly targetType: DiscountTargetType;
  readonly targetReferences: readonly PromotionTargetReferenceReadModel[];
  readonly effectType: DiscountEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly minOrderSubtotalInToman: number | null;
  readonly minEligibleQuantity: number | null;
  readonly allowedFulfillmentTypes: readonly PromotionFulfillmentType[] | null;
  readonly priority: number;
  readonly stackingMode: StackingMode;
  readonly exclusivityGroup: string | null;
  readonly maxTotalApplications: number | null;
  readonly maxApplicationsPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
