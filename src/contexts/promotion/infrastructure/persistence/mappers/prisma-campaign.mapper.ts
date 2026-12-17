import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Campaign } from '../../../domain/entities/campaign.entity.js';
import type { CampaignStatus } from '../../../domain/types/campaign-status.type.js';
import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';

export const campaignWithScopesInclude = {
  branchScopes: {
    orderBy: {
      branchId: 'asc' as const,
    },
  },
} satisfies Prisma.CampaignInclude;

export type CampaignRecord = Prisma.CampaignGetPayload<{
  include: typeof campaignWithScopesInclude;
}>;

export class PrismaCampaignMapper {
  static toDomain(record: CampaignRecord): Campaign {
    return Campaign.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      ownerType: record.ownerType as PromotionOwnerType,
      ownerBranchId: record.ownerBranchId,
      name: record.name,
      description: record.description,
      scopeType: record.scopeType as ExecutionScopeType,
      selectedBranchIds: record.branchScopes.map((scope) => scope.branchId),
      startsAt: record.startsAt,
      endsAt: record.endsAt,
      status: record.status as CampaignStatus,
      version: record.version,
      createdByUserId: record.createdByUserId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }
}
