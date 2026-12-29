import type { CampaignInitialStatus } from '../../../domain/types/campaign-status.type.js';
import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import { CampaignReadModel } from '../../read-models/campaign.read-model.js';

export interface CreateCampaignCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status?: CampaignInitialStatus;
}

export type CreateCampaignCommandResult = CampaignReadModel;

export class CreateCampaignCommand {
  constructor(readonly input: CreateCampaignCommandInput) {}
}
