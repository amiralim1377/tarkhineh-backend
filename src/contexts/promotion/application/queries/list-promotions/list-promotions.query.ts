import type { PromotionActivationMode } from '../../../domain/types/activation-mode.type.js';
import type { DiscountTargetType } from '../../../domain/types/discount-target-type.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import type { PromotionStatus } from '../../../domain/types/promotion-status.type.js';

export interface ListPromotionsQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly ownerType?: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly campaignId?: string | null;
  readonly status?: PromotionStatus;
  readonly activationMode?: PromotionActivationMode;
  readonly targetType?: DiscountTargetType;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export class ListPromotionsQuery {
  constructor(readonly input: ListPromotionsQueryInput) {}
}
