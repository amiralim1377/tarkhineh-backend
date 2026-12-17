import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';

export interface CreateCouponCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly promotionId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly branchId?: string | null;
  readonly code: string;
  readonly status?: 'ENABLED' | 'PAUSED';
  readonly startsAt?: Date | null;
  readonly endsAt?: Date | null;
  readonly maxTotalUses?: number | null;
  readonly maxUsesPerCustomer?: number | null;
}

export class CreateCouponCommand {
  constructor(readonly input: CreateCouponCommandInput) {}
}
