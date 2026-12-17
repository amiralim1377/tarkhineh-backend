import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CouponCodeAlreadyExistsError } from '../../application/errors/coupon-code-already-exists.error.js';
import { PromotionConcurrencyConflictError } from '../../application/errors/promotion-concurrency-conflict.error.js';
import type {
  CouponRepository,
  FindCouponsPageInput,
} from '../../application/ports/coupon.repository.port.js';
import type { Coupon } from '../../domain/entities/coupon.entity.js';
import { COUPON_STATUS } from '../../domain/types/coupon-status.type.js';
import { PrismaCouponMapper } from './mappers/prisma-coupon.mapper.js';

@Injectable()
export class PrismaCouponRepository implements CouponRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async save(coupon: Coupon): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        // Serialize org+code namespace checks across org-wide and branch-specific coupons.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('promotion_coupon_code:' || ${coupon.organizationId} || ':' || ${coupon.code.value}))`;

        const collision = await tx.coupon.findFirst({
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

        await tx.coupon.create({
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
      });
    } catch (error) {
      if (error instanceof CouponCodeAlreadyExistsError) {
        throw error;
      }
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new CouponCodeAlreadyExistsError(coupon.code.value);
      }
      throw normalizePrismaError(error);
    }
  }

  async update(coupon: Coupon): Promise<void> {
    try {
      const result = await this.prisma.coupon.updateMany({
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
    } catch (error) {
      if (error instanceof PromotionConcurrencyConflictError) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  async findById(
    organizationId: string,
    couponId: string,
  ): Promise<Coupon | null> {
    try {
      const record = await this.prisma.coupon.findFirst({
        where: {
          id: couponId.trim(),
          organizationId: organizationId.trim(),
        },
      });

      return record ? PrismaCouponMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<readonly Coupon[]> {
    try {
      const records = await this.prisma.coupon.findMany({
        where: {
          organizationId: organizationId.trim(),
          promotionId: promotionId.trim(),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      });

      return records.map((record) => PrismaCouponMapper.toDomain(record));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findMatchingCodesForBranch(input: {
    readonly organizationId: string;
    readonly branchId: string;
    readonly normalizedCodes: readonly string[];
  }): Promise<readonly Coupon[]> {
    const normalizedCodes = [...new Set(input.normalizedCodes)];
    if (normalizedCodes.length === 0) {
      return [];
    }

    try {
      const records = await this.prisma.coupon.findMany({
        where: {
          organizationId: input.organizationId.trim(),
          code: { in: normalizedCodes },
          status: { not: COUPON_STATUS.ARCHIVED },
          OR: [{ branchId: null }, { branchId: input.branchId.trim() }],
        },
      });

      return records.map((record) => PrismaCouponMapper.toDomain(record));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findPage(input: FindCouponsPageInput): Promise<{
    readonly items: readonly Coupon[];
    readonly totalItems: number;
  }> {
    const where: Prisma.CouponWhereInput = {
      organizationId: input.organizationId.trim(),
      ...(input.promotionId !== undefined
        ? { promotionId: input.promotionId.trim() }
        : {}),
      ...(input.ownerType !== undefined ? { ownerType: input.ownerType } : {}),
      ...(input.ownerBranchId !== undefined
        ? { ownerBranchId: input.ownerBranchId }
        : {}),
      ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.search
        ? {
            code: {
              contains: input.search.trim().toUpperCase(),
            },
          }
        : {}),
    };

    try {
      const [records, totalItems] = await this.prisma.$transaction([
        this.prisma.coupon.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          skip: input.offset,
          take: input.limit,
        }),
        this.prisma.coupon.count({ where }),
      ]);

      return {
        items: records.map((record) => PrismaCouponMapper.toDomain(record)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
