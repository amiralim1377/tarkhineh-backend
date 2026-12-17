import type { CampaignStatus } from '../../../domain/types/campaign-status.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';

export interface ListCampaignsQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly ownerType?: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly status?: CampaignStatus;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export class ListCampaignsQuery {
  constructor(readonly input: ListCampaignsQueryInput) {}
}
