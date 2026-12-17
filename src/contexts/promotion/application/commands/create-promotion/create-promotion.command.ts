import type { PromotionActivationMode } from '../../../domain/types/activation-mode.type.js';
import type { DiscountEffectType } from '../../../domain/types/discount-effect-type.type.js';
import type { DiscountTargetType } from '../../../domain/types/discount-target-type.type.js';
import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';
import type { FixedDiscountApplicationBasis } from '../../../domain/types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../../../domain/types/fulfillment-channel.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import type { StackingMode } from '../../../domain/types/stacking-mode.type.js';
import type { DiscountTargetReference } from '../../../domain/value-objects/discount-target.vo.js';

export interface CreatePromotionCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly campaignId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status?: 'DRAFT' | 'ENABLED';
  readonly activationMode: PromotionActivationMode;
  readonly targetType: DiscountTargetType;
  readonly targetReferences?: readonly DiscountTargetReference[];
  readonly effectType: DiscountEffectType;
  readonly percentageBps?: number | null;
  readonly fixedAmountInToman?: number | null;
  readonly applicationBasis?: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman?: number | null;
  readonly minOrderSubtotalInToman?: number | null;
  readonly minEligibleQuantity?: number | null;
  readonly allowedFulfillmentTypes?: readonly PromotionFulfillmentType[] | null;
  readonly priority?: number;
  readonly stackingMode: StackingMode;
  readonly exclusivityGroup?: string | null;
  readonly maxTotalApplications?: number | null;
  readonly maxApplicationsPerCustomer?: number | null;
}

export class CreatePromotionCommand {
  constructor(readonly input: CreatePromotionCommandInput) {}
}
