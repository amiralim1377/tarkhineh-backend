import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { CouponCodeAlreadyExistsError } from '../../application/errors/coupon-code-already-exists.error.js';
import { PromotionConcurrencyConflictError } from '../../application/errors/promotion-concurrency-conflict.error.js';
import type {
  CouponMutationPort,
  PromotionCampaignTransactionPort,
  PromotionMutationPort,
  PromotionUnitOfWork,
  PromotionUnitOfWorkContext,
} from '../../application/ports/promotion-unit-of-work.port.js';
import type { Campaign } from '../../domain/entities/campaign.js';
import type { Coupon } from '../../domain/entities/coupon.js';
import type { Promotion } from '../../domain/entities/promotion.js';
import { COUPON_STATUS } from '../../domain/types/coupon-status.type.js';
import { COUPON_USAGE_STATUS } from '../../domain/types/coupon-usage-status.type.js';
import {
  campaignWithScopesInclude,
  PrismaCampaignMapper,
} from './mappers/prisma-campaign.mapper.js';
import { PrismaCouponMapper } from './mappers/prisma-coupon.mapper.js';
import {
  PrismaPromotionMapper,
  promotionWithRelationsInclude,
} from './mappers/prisma-promotion.mapper.js';

class PrismaPromotionTransactionContext
  implements
    PromotionCampaignTransactionPort,
    PromotionMutationPort,
    CouponMutationPort
{
  constructor(private readonly tx: Prisma.TransactionClient) {}

  async findAndLockCampaign(
    organizationId: string,
    campaignId: string,
  ): Promise<Campaign | null> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedCampaignId = campaignId.trim();

    await this.tx.$queryRaw`
      SELECT "id"
      FROM "Campaign"
      WHERE "organizationId" = ${normalizedOrganizationId}
        AND "id" = ${normalizedCampaignId}
      FOR UPDATE
    `;

    const record = await this.tx.campaign.findFirst({
      where: {
        organizationId: normalizedOrganizationId,
        id: normalizedCampaignId,
      },
      include: campaignWithScopesInclude,
    });

    return record ? PrismaCampaignMapper.toDomain(record) : null;
  }

  async findAndLockPromotion(
    organizationId: string,
    promotionId: string,
  ): Promise<Promotion | null> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedPromotionId = promotionId.trim();

    await this.tx.$queryRaw`
      SELECT "id"
      FROM "Promotion"
      WHERE "organizationId" = ${normalizedOrganizationId}
        AND "id" = ${normalizedPromotionId}
      FOR UPDATE
    `;

    const record = await this.tx.promotion.findFirst({
      where: {
        organizationId: normalizedOrganizationId,
        id: normalizedPromotionId,
      },
      include: promotionWithRelationsInclude,
    });

    return record ? PrismaPromotionMapper.toDomain(record) : null;
  }

  async findAndLockAttachedPromotions(
    organizationId: string,
    campaignId: string,
  ): Promise<readonly Promotion[]> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedCampaignId = campaignId.trim();

    await this.tx.$queryRaw`
      SELECT "id"
      FROM "Promotion"
      WHERE "organizationId" = ${normalizedOrganizationId}
        AND "campaignId" = ${normalizedCampaignId}
      ORDER BY "id" ASC
      FOR UPDATE
    `;

    const records = await this.tx.promotion.findMany({
      where: {
        organizationId: normalizedOrganizationId,
        campaignId: normalizedCampaignId,
      },
      include: promotionWithRelationsInclude,
      orderBy: [{ id: 'asc' }],
    });

    return records.map((record) => PrismaPromotionMapper.toDomain(record));
  }

  async findAndLockCouponsByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<readonly Coupon[]> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedPromotionId = promotionId.trim();

    await this.tx.$queryRaw`
      SELECT "id"
      FROM "Coupon"
      WHERE "organizationId" = ${normalizedOrganizationId}
        AND "promotionId" = ${normalizedPromotionId}
      ORDER BY "id" ASC
      FOR UPDATE
    `;

    const records = await this.tx.coupon.findMany({
      where: {
        organizationId: normalizedOrganizationId,
        promotionId: normalizedPromotionId,
      },
      orderBy: [{ id: 'asc' }],
    });

    return records.map((record) => PrismaCouponMapper.toDomain(record));
  }

  async findAndLockCoupon(
    organizationId: string,
    couponId: string,
  ): Promise<Coupon | null> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedCouponId = couponId.trim();

    await this.tx.$queryRaw`
      SELECT "id"
      FROM "Coupon"
      WHERE "organizationId" = ${normalizedOrganizationId}
        AND "id" = ${normalizedCouponId}
      FOR UPDATE
    `;

    const record = await this.tx.coupon.findFirst({
      where: {
        organizationId: normalizedOrganizationId,
        id: normalizedCouponId,
      },
    });

    return record ? PrismaCouponMapper.toDomain(record) : null;
  }

  async reconcilePromotionCountersFromLedger(
    organizationId: string,
    promotionId: string,
    now: Date,
  ): Promise<Promotion | null> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedPromotionId = promotionId.trim();

    await this.tx.promotionUsage.updateMany({
      where: {
        organizationId: normalizedOrganizationId,
        promotionId: normalizedPromotionId,
        status: COUPON_USAGE_STATUS.RESERVED,
        expiresAt: { lte: now },
      },
      data: {
        status: COUPON_USAGE_STATUS.EXPIRED,
        releasedAt: now,
        releaseReason: 'RESERVATION_EXPIRED',
        updatedAt: now,
      },
    });

    const grouped = await this.tx.promotionUsage.groupBy({
      by: ['status'],
      where: {
        organizationId: normalizedOrganizationId,
        promotionId: normalizedPromotionId,
        status: {
          in: [COUPON_USAGE_STATUS.RESERVED, COUPON_USAGE_STATUS.REDEEMED],
        },
      },
      _count: { _all: true },
    });

    let reserved = 0;
    let redeemed = 0;

    for (const row of grouped) {
      if (row.status === COUPON_USAGE_STATUS.RESERVED) {
        reserved = row._count._all;
      }

      if (row.status === COUPON_USAGE_STATUS.REDEEMED) {
        redeemed = row._count._all;
      }
    }

    await this.tx.promotion.update({
      where: { id: normalizedPromotionId },
      data: {
        reservedCount: reserved,
        redeemedCount: redeemed,
      },
    });

    const record = await this.tx.promotion.findFirst({
      where: {
        organizationId: normalizedOrganizationId,
        id: normalizedPromotionId,
      },
      include: promotionWithRelationsInclude,
    });

    return record ? PrismaPromotionMapper.toDomain(record) : null;
  }

  async reconcileCouponCountersFromLedger(
    organizationId: string,
    couponId: string,
    now: Date,
  ): Promise<Coupon | null> {
    const normalizedOrganizationId = organizationId.trim();
    const normalizedCouponId = couponId.trim();

    await this.tx.couponUsage.updateMany({
      where: {
        organizationId: normalizedOrganizationId,
        couponId: normalizedCouponId,
        status: COUPON_USAGE_STATUS.RESERVED,
        expiresAt: { lte: now },
      },
      data: {
        status: COUPON_USAGE_STATUS.EXPIRED,
        releasedAt: now,
        releaseReason: 'RESERVATION_EXPIRED',
        updatedAt: now,
      },
    });

    const grouped = await this.tx.couponUsage.groupBy({
      by: ['status'],
      where: {
        organizationId: normalizedOrganizationId,
        couponId: normalizedCouponId,
        status: {
          in: [COUPON_USAGE_STATUS.RESERVED, COUPON_USAGE_STATUS.REDEEMED],
        },
      },
      _count: { _all: true },
    });

    let reserved = 0;
    let redeemed = 0;

    for (const row of grouped) {
      if (row.status === COUPON_USAGE_STATUS.RESERVED) {
        reserved = row._count._all;
      }

      if (row.status === COUPON_USAGE_STATUS.REDEEMED) {
        redeemed = row._count._all;
      }
    }

    await this.tx.coupon.update({
      where: { id: normalizedCouponId },
      data: {
        reservedCount: reserved,
        redeemedCount: redeemed,
      },
    });

    const record = await this.tx.coupon.findFirst({
      where: {
        organizationId: normalizedOrganizationId,
        id: normalizedCouponId,
      },
    });

    return record ? PrismaCouponMapper.toDomain(record) : null;
  }

  async savePromotion(promotion: Promotion): Promise<void> {
    await this.tx.promotion.create({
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
  }

  async updatePromotion(promotion: Promotion): Promise<void> {
    const result = await this.tx.promotion.updateMany({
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
        allowedFulfillmentTypes: promotion.eligibility.allowedFulfillmentTypes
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
      throw new PromotionConcurrencyConflictError('Promotion', promotion.id);
    }

    await this.tx.promotionBranchScope.deleteMany({
      where: { promotionId: promotion.id },
    });

    if (promotion.scope.selectedBranchIds.length > 0) {
      await this.tx.promotionBranchScope.createMany({
        data: promotion.scope.selectedBranchIds.map((branchId) => ({
          id: new UniqueId().getValue(),
          promotionId: promotion.id,
          branchId,
        })),
      });
    }

    await this.tx.promotionTarget.deleteMany({
      where: { promotionId: promotion.id },
    });

    if (promotion.target.references.length > 0) {
      await this.tx.promotionTarget.createMany({
        data: promotion.target.references.map((ref) => ({
          id: new UniqueId().getValue(),
          promotionId: promotion.id,
          referenceType: ref.referenceType,
          referenceId: ref.referenceId,
        })),
      });
    }
  }

  async updateCampaign(campaign: Campaign): Promise<void> {
    const result = await this.tx.campaign.updateMany({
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

    await this.tx.campaignBranchScope.deleteMany({
      where: { campaignId: campaign.id },
    });

    if (campaign.scope.selectedBranchIds.length > 0) {
      await this.tx.campaignBranchScope.createMany({
        data: campaign.scope.selectedBranchIds.map((branchId) => ({
          id: new UniqueId().getValue(),
          campaignId: campaign.id,
          branchId,
        })),
      });
    }
  }

  async saveCoupon(coupon: Coupon): Promise<void> {
    await this.tx.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtext(
          'promotion_coupon_code:' ||
          ${coupon.organizationId} ||
          ':' ||
          ${coupon.code.value}
        )
      )
    `;

    const collision = await this.tx.coupon.findFirst({
      where: {
        organizationId: coupon.organizationId,
        code: coupon.code.value,
        status: { not: COUPON_STATUS.ARCHIVED },
        ...(coupon.branchId === null
          ? {}
          : {
              OR: [{ branchId: null }, { branchId: coupon.branchId }],
            }),
      },
      select: { id: true },
    });

    if (collision) {
      throw new CouponCodeAlreadyExistsError(coupon.code.value);
    }

    try {
      await this.tx.coupon.create({
        data: {
          id: coupon.id,
          organizationId: coupon.organizationId,
          promotionId: coupon.promotionId,
          ownerType: coupon.ownerType,
          ownerBranchId: coupon.ownerBranchId,
          branchId: coupon.branchId,
          code: coupon.code.value,
          status: coupon.status,
          startsAt: coupon.schedule?.startsAt ?? null,
          endsAt: coupon.schedule?.endsAt ?? null,
          maxTotalUses: coupon.maxTotalUses,
          maxUsesPerCustomer: coupon.maxUsesPerCustomer,
          reservedCount: coupon.reservedCount,
          redeemedCount: coupon.redeemedCount,
          version: coupon.version,
          createdByUserId: coupon.createdByUserId,
          createdAt: coupon.createdAt,
          updatedAt: coupon.updatedAt,
        },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new CouponCodeAlreadyExistsError(coupon.code.value);
      }

      throw error;
    }
  }

  async updateCoupon(coupon: Coupon): Promise<void> {
    const result = await this.tx.coupon.updateMany({
      where: {
        id: coupon.id,
        organizationId: coupon.organizationId,
        version: coupon.version,
      },
      data: {
        status: coupon.status,
        startsAt: coupon.schedule?.startsAt ?? null,
        endsAt: coupon.schedule?.endsAt ?? null,
        maxTotalUses: coupon.maxTotalUses,
        maxUsesPerCustomer: coupon.maxUsesPerCustomer,
        version: { increment: 1 },
        updatedAt: coupon.updatedAt,
      },
    });

    if (result.count === 0) {
      throw new PromotionConcurrencyConflictError('Coupon', coupon.id);
    }
  }
}

@Injectable()
export class PrismaPromotionUnitOfWork implements PromotionUnitOfWork {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async execute<T>(
    operation: (context: PromotionUnitOfWorkContext) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(async (prismaTx) => {
        const transactionContext = new PrismaPromotionTransactionContext(
          prismaTx,
        );

        return operation({
          campaignRepository: transactionContext,
          promotionRepository: transactionContext,
          couponRepository: transactionContext,
        });
      });
    } catch (error) {
      if (
        error instanceof CouponCodeAlreadyExistsError ||
        error instanceof PromotionConcurrencyConflictError
      ) {
        throw error;
      }

      if (
        error instanceof Error &&
        error.name &&
        !(
          'code' in error &&
          String((error as { code?: unknown }).code).startsWith('P')
        )
      ) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }
}
