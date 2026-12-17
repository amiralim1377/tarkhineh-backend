import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';

export interface UpdateCampaignCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly campaignId: string;
  readonly name?: string;
  readonly description?: string | null;
  readonly scopeType?: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt?: Date;
  readonly endsAt?: Date;
}

export class UpdateCampaignCommand {
  constructor(readonly input: UpdateCampaignCommandInput) {}
}
