import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import type {
  CampaignRepository,
  FindCampaignsPageInput,
} from '../../application/ports/campaign.repository.port.js';
import { PromotionConcurrencyConflictError } from '../../application/errors/promotion-concurrency-conflict.error.js';
import type { Campaign } from '../../domain/entities/campaign.entity.js';
import {
  PrismaCampaignMapper,
  campaignWithScopesInclude,
  type CampaignRecord,
} from './mappers/prisma-campaign.mapper.js';

@Injectable()
export class PrismaCampaignRepository implements CampaignRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async save(campaign: Campaign): Promise<void> {
    try {
      await this.prisma.campaign.create({
        data: {
          id: campaign.id,
          organizationId: campaign.organizationId,
          ownerType: campaign.ownerType,
          ownerBranchId: campaign.ownerBranchId,
          name: campaign.name,
          description: campaign.description,
          scopeType: campaign.scope.scopeType,
          startsAt: campaign.schedule.startsAt,
          endsAt: campaign.schedule.endsAt,
          status: campaign.status,
          version: campaign.version,
          createdByUserId: campaign.createdByUserId,
          createdAt: campaign.createdAt,
          updatedAt: campaign.updatedAt,
          branchScopes:
            campaign.scope.selectedBranchIds.length > 0
              ? {
                  create: campaign.scope.selectedBranchIds.map((branchId) => ({
                    id: new UniqueId().getValue(),
                    branchId,
                  })),
                }
              : undefined,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async update(campaign: Campaign): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const result = await tx.campaign.updateMany({
          where: {
            id: campaign.id,
            organizationId: campaign.organizationId,
            version: campaign.version,
          },
          data: {
            name: campaign.name,
            description: campaign.description,
            scopeType: campaign.scope.scopeType,
            startsAt: campaign.schedule.startsAt,
            endsAt: campaign.schedule.endsAt,
            status: campaign.status,
            version: { increment: 1 },
            updatedAt: campaign.updatedAt,
          },
        });

        if (result.count === 0) {
          throw new PromotionConcurrencyConflictError('Campaign', campaign.id);
        }

        await tx.campaignBranchScope.deleteMany({
          where: { campaignId: campaign.id },
        });

        if (campaign.scope.selectedBranchIds.length > 0) {
          await tx.campaignBranchScope.createMany({
            data: campaign.scope.selectedBranchIds.map((branchId) => ({
              id: new UniqueId().getValue(),
              campaignId: campaign.id,
              branchId,
            })),
          });
        }
      });
    } catch (error) {
      if (error instanceof PromotionConcurrencyConflictError) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  async findById(
    organizationId: string,
    campaignId: string,
  ): Promise<Campaign | null> {
    try {
      const record = await this.prisma.campaign.findFirst({
        where: {
          id: campaignId.trim(),
          organizationId: organizationId.trim(),
        },
        include: campaignWithScopesInclude,
      });

      return record ? PrismaCampaignMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIds(
    organizationId: string,
    campaignIds: readonly string[],
  ): Promise<ReadonlyMap<string, Campaign>> {
    const normalizedIds = [
      ...new Set(campaignIds.map((id) => id.trim()).filter(Boolean)),
    ];
    if (normalizedIds.length === 0) {
      return new Map();
    }

    try {
      const records: CampaignRecord[] = await this.prisma.campaign.findMany({
        where: {
          organizationId: organizationId.trim(),
          id: { in: normalizedIds },
        },
        include: campaignWithScopesInclude,
      });

      return new Map(
        records.map((record) => [
          record.id,
          PrismaCampaignMapper.toDomain(record),
        ]),
      );
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findPage(input: FindCampaignsPageInput): Promise<{
    readonly items: readonly Campaign[];
    readonly totalItems: number;
  }> {
    const where: Prisma.CampaignWhereInput = {
      organizationId: input.organizationId.trim(),
      ...(input.ownerType !== undefined ? { ownerType: input.ownerType } : {}),
      ...(input.ownerBranchId !== undefined
        ? { ownerBranchId: input.ownerBranchId }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.search
        ? {
            name: {
              contains: input.search,
              mode: 'insensitive',
            },
          }
        : {}),
    };

    try {
      const [records, totalItems] = await this.prisma.$transaction([
        this.prisma.campaign.findMany({
          where,
          include: campaignWithScopesInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: input.offset,
          take: input.limit,
        }),
        this.prisma.campaign.count({ where }),
      ]);

      return {
        items: records.map((record) => PrismaCampaignMapper.toDomain(record)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
