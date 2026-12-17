import type { CampaignStatus } from '../../domain/types/campaign-status.type.js';
import type { ExecutionScopeType } from '../../domain/types/execution-scope-type.type.js';
import type { PromotionOwnerType } from '../../domain/types/owner-type.type.js';
import type { ScheduleStatus } from '../../domain/types/schedule-status.type.js';

export interface CampaignReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: CampaignStatus;
  readonly scheduleStatus: ScheduleStatus;
  readonly isOperational: boolean;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
