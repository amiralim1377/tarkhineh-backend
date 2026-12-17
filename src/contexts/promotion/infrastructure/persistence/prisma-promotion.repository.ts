import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { PromotionConcurrencyConflictError } from '../../application/errors/promotion-concurrency-conflict.error.js';
import type {
  FindPromotionsPageInput,
  PromotionRepository,
} from '../../application/ports/promotion.repository.port.js';
import type { Promotion } from '../../domain/entities/promotion.entity.js';
import { PROMOTION_ACTIVATION_MODE } from '../../domain/types/activation-mode.type.js';
import { EXECUTION_SCOPE_TYPE } from '../../domain/types/execution-scope-type.type.js';
import { PROMOTION_STATUS } from '../../domain/types/promotion-status.type.js';
import {
  PrismaPromotionMapper,
  promotionWithRelationsInclude,
  type PromotionRecord,
} from './mappers/prisma-promotion.mapper.js';

@Injectable()
export class PrismaPromotionRepository implements PromotionRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async save(promotion: Promotion): Promise<void> {
    try {
      await this.prisma.promotion.create({
        data: {
          id: promotion.id,
          organizationId: promotion.organizationId,
          ownerType: promotion.ownerType,
          ownerBranchId: promotion.ownerBranchId,
          campaignId: promotion.campaignId,
          name: promotion.name,
          description: promotion.description,
          scopeType: promotion.scope.scopeType,
          startsAt: promotion.schedule.startsAt,
          endsAt: promotion.schedule.endsAt,
          status: promotion.status,
          activationMode: promotion.activationMode,
          targetType: promotion.target.targetType,
          effectType: promotion.effect.effectType,
          percentageBps: promotion.effect.percentageBps,
          fixedAmountInToman:
            promotion.effect.fixedAmount !== null
              ? BigInt(promotion.effect.fixedAmount.amountInToman)
              : null,
          applicationBasis: promotion.effect.applicationBasis,
          maxDiscountAmountInToman:
            promotion.effect.maxDiscountAmount !== null
              ? BigInt(promotion.effect.maxDiscountAmount.amountInToman)
              : null,
          minOrderSubtotalInToman:
            promotion.eligibility.minOrderSubtotal !== null
              ? BigInt(promotion.eligibility.minOrderSubtotal.amountInToman)
              : null,
          minEligibleQuantity: promotion.eligibility.minEligibleQuantity,
          allowedFulfillmentTypes: promotion.eligibility.allowedFulfillmentTypes
            ? [...promotion.eligibility.allowedFulfillmentTypes]
            : [],
          priority: promotion.stacking.priority,
          stackingMode: promotion.stacking.stackingMode,
          exclusivityGroup: promotion.stacking.exclusivityGroup,
          maxTotalApplications: promotion.maxTotalApplications,
          maxApplicationsPerCustomer: promotion.maxApplicationsPerCustomer,
          reservedCount: promotion.reservedCount,
          redeemedCount: promotion.redeemedCount,
          version: promotion.version,
          createdByUserId: promotion.createdByUserId,
          createdAt: promotion.createdAt,
          updatedAt: promotion.updatedAt,
          branchScopes:
            promotion.scope.selectedBranchIds.length > 0
              ? {
                  create: promotion.scope.selectedBranchIds.map((branchId) => ({
                    id: new UniqueId().getValue(),
                    branchId,
                  })),
                }
              : undefined,
          targets:
            promotion.target.references.length > 0
              ? {
                  create: promotion.target.references.map((ref) => ({
                    id: new UniqueId().getValue(),
                    referenceType: ref.referenceType,
                    referenceId: ref.referenceId,
                  })),
                }
              : undefined,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async update(promotion: Promotion): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const result = await tx.promotion.updateMany({
          where: {
            id: promotion.id,
            organizationId: promotion.organizationId,
            version: promotion.version,
          },
          data: {
            campaignId: promotion.campaignId,
            name: promotion.name,
            description: promotion.description,
            scopeType: promotion.scope.scopeType,
            startsAt: promotion.schedule.startsAt,
            endsAt: promotion.schedule.endsAt,
            status: promotion.status,
            activationMode: promotion.activationMode,
            targetType: promotion.target.targetType,
            effectType: promotion.effect.effectType,
            percentageBps: promotion.effect.percentageBps,
            fixedAmountInToman:
              promotion.effect.fixedAmount !== null
                ? BigInt(promotion.effect.fixedAmount.amountInToman)
                : null,
            applicationBasis: promotion.effect.applicationBasis,
            maxDiscountAmountInToman:
              promotion.effect.maxDiscountAmount !== null
                ? BigInt(promotion.effect.maxDiscountAmount.amountInToman)
                : null,
            minOrderSubtotalInToman:
              promotion.eligibility.minOrderSubtotal !== null
                ? BigInt(promotion.eligibility.minOrderSubtotal.amountInToman)
                : null,
            minEligibleQuantity: promotion.eligibility.minEligibleQuantity,
            allowedFulfillmentTypes: promotion.eligibility
              .allowedFulfillmentTypes
              ? [...promotion.eligibility.allowedFulfillmentTypes]
              : [],
            priority: promotion.stacking.priority,
            stackingMode: promotion.stacking.stackingMode,
            exclusivityGroup: promotion.stacking.exclusivityGroup,
            maxTotalApplications: promotion.maxTotalApplications,
            maxApplicationsPerCustomer: promotion.maxApplicationsPerCustomer,
            version: { increment: 1 },
            updatedAt: promotion.updatedAt,
          },
        });

        if (result.count === 0) {
          throw new PromotionConcurrencyConflictError(
            'Promotion',
            promotion.id,
          );
        }

        await tx.promotionBranchScope.deleteMany({
          where: { promotionId: promotion.id },
        });
        if (promotion.scope.selectedBranchIds.length > 0) {
          await tx.promotionBranchScope.createMany({
            data: promotion.scope.selectedBranchIds.map((branchId) => ({
              id: new UniqueId().getValue(),
              promotionId: promotion.id,
              branchId,
            })),
          });
        }

        await tx.promotionTarget.deleteMany({
          where: { promotionId: promotion.id },
        });
        if (promotion.target.references.length > 0) {
          await tx.promotionTarget.createMany({
            data: promotion.target.references.map((ref) => ({
              id: new UniqueId().getValue(),
              promotionId: promotion.id,
              referenceType: ref.referenceType,
              referenceId: ref.referenceId,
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
    promotionId: string,
  ): Promise<Promotion | null> {
    try {
      const record = await this.prisma.promotion.findFirst({
        where: {
          id: promotionId.trim(),
          organizationId: organizationId.trim(),
        },
        include: promotionWithRelationsInclude,
      });

      return record ? PrismaPromotionMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIds(
    organizationId: string,
    promotionIds: readonly string[],
  ): Promise<ReadonlyMap<string, Promotion>> {
    const normalizedIds = [
      ...new Set(promotionIds.map((id) => id.trim()).filter(Boolean)),
    ];
    if (normalizedIds.length === 0) {
      return new Map();
    }

    try {
      const records: PromotionRecord[] = await this.prisma.promotion.findMany({
        where: {
          organizationId: organizationId.trim(),
          id: { in: normalizedIds },
        },
        include: promotionWithRelationsInclude,
      });

      return new Map(
        records.map((record) => [
          record.id,
          PrismaPromotionMapper.toDomain(record),
        ]),
      );
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findAttachedToCampaign(
    organizationId: string,
    campaignId: string,
  ): Promise<readonly Promotion[]> {
    try {
      const records = await this.prisma.promotion.findMany({
        where: {
          organizationId: organizationId.trim(),
          campaignId: campaignId.trim(),
        },
        include: promotionWithRelationsInclude,
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });

      return records.map((record) => PrismaPromotionMapper.toDomain(record));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findActiveAutomaticCandidatesForBranch(input: {
    readonly organizationId: string;
    readonly branchId: string;
    readonly now: Date;
  }): Promise<readonly Promotion[]> {
    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();

    try {
      const records = await this.prisma.promotion.findMany({
        where: {
          organizationId,
          status: PROMOTION_STATUS.ENABLED,
          activationMode: {
            in: [
              PROMOTION_ACTIVATION_MODE.AUTOMATIC,
              PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON,
            ],
          },
          startsAt: { lte: input.now },
          endsAt: { gt: input.now },
          OR: [
            { scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES },
            { branchScopes: { some: { branchId } } },
          ],
        },
        include: promotionWithRelationsInclude,
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
      });

      return records.map((record) => PrismaPromotionMapper.toDomain(record));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findPage(input: FindPromotionsPageInput): Promise<{
    readonly items: readonly Promotion[];
    readonly totalItems: number;
  }> {
    const where: Prisma.PromotionWhereInput = {
      organizationId: input.organizationId.trim(),
      ...(input.ownerType !== undefined ? { ownerType: input.ownerType } : {}),
      ...(input.ownerBranchId !== undefined
        ? { ownerBranchId: input.ownerBranchId }
        : {}),
      ...(input.campaignId !== undefined
        ? { campaignId: input.campaignId }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.activationMode !== undefined
        ? { activationMode: input.activationMode }
        : {}),
      ...(input.targetType !== undefined
        ? { targetType: input.targetType }
        : {}),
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
        this.prisma.promotion.findMany({
          where,
          include: promotionWithRelationsInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: input.offset,
          take: input.limit,
        }),
        this.prisma.promotion.count({ where }),
      ]);

      return {
        items: records.map((record) => PrismaPromotionMapper.toDomain(record)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
