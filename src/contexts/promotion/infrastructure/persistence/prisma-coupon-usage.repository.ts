import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CouponNotFoundError } from '../../application/errors/coupon-not-found.error.js';
import { CouponReservationConflictError } from '../../application/errors/coupon-reservation-conflict.error.js';
import { CouponReservationNotFoundError } from '../../application/errors/coupon-reservation-not-found.error.js';
import { PromotionNotFoundError } from '../../application/errors/promotion-not-found.error.js';
import type {
  CouponUsageRepository,
  CouponUsageSummaryMetrics,
  ReserveCouponTransactionItem,
} from '../../application/ports/coupon-usage.repository.port.js';
import { CouponUsage } from '../../domain/entities/coupon-usage.entity.js';
import { CouponUsageLimitExceededError } from '../../domain/errors/coupon-usage-limit-exceeded.error.js';
import { COUPON_STATUS } from '../../domain/types/coupon-status.type.js';
import {
  COUPON_USAGE_STATUS,
  type CouponUsageStatus,
} from '../../domain/types/coupon-usage-status.type.js';
import { EXECUTION_SCOPE_TYPE } from '../../domain/types/execution-scope-type.type.js';
import { PROMOTION_STATUS } from '../../domain/types/promotion-status.type.js';
import { PrismaCouponUsageMapper } from './mappers/prisma-coupon-usage.mapper.js';
import { toSafeInteger } from './mappers/prisma-promotion.mapper.js';

@Injectable()
export class PrismaCouponUsageRepository implements CouponUsageRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async countActiveCustomerUsageForCoupons(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly couponIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>> {
    const couponIds = [
      ...new Set(input.couponIds.map((id) => id.trim()).filter(Boolean)),
    ];
    if (couponIds.length === 0) {
      return new Map();
    }

    try {
      const grouped = await this.prisma.couponUsage.groupBy({
        by: ['couponId'],
        where: {
          organizationId: input.organizationId.trim(),
          customerId: input.customerId.trim(),
          couponId: { in: couponIds },
          OR: [
            { status: COUPON_USAGE_STATUS.REDEEMED },
            {
              status: COUPON_USAGE_STATUS.RESERVED,
              expiresAt: { gt: input.now },
            },
          ],
        },
        _count: { _all: true },
      });

      return new Map(grouped.map((row) => [row.couponId, row._count._all]));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async countActiveCustomerUsageForPromotions(input: {
    readonly organizationId: string;
    readonly customerId: string;
    readonly promotionIds: readonly string[];
    readonly now: Date;
  }): Promise<ReadonlyMap<string, number>> {
    const promotionIds = [
      ...new Set(input.promotionIds.map((id) => id.trim()).filter(Boolean)),
    ];
    if (promotionIds.length === 0) {
      return new Map();
    }

    try {
      const grouped = await this.prisma.couponUsage.groupBy({
        by: ['promotionId'],
        where: {
          organizationId: input.organizationId.trim(),
          customerId: input.customerId.trim(),
          promotionId: { in: promotionIds },
          OR: [
            { status: COUPON_USAGE_STATUS.REDEEMED },
            {
              status: COUPON_USAGE_STATUS.RESERVED,
              expiresAt: { gt: input.now },
            },
          ],
        },
        _count: { _all: true },
      });

      return new Map(grouped.map((row) => [row.promotionId, row._count._all]));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async reserveCouponsAtomically(input: {
    readonly organizationId: string;
    readonly items: readonly ReserveCouponTransactionItem[];
    readonly now: Date;
  }): Promise<readonly CouponUsage[]> {
    const organizationId = input.organizationId.trim();
    if (input.items.length === 0) {
      return [];
    }

    const sortedItems = [...input.items].sort((a, b) => {
      const couponCmp = a.couponId.localeCompare(b.couponId);
      if (couponCmp !== 0) {
        return couponCmp;
      }
      return a.reservationKey.localeCompare(b.reservationKey);
    });

    const requestedCouponIds = [
      ...new Set(sortedItems.map((item) => item.couponId.trim())),
    ].sort();
    const requestedPromotionIds = [
      ...new Set(sortedItems.map((item) => item.promotionId.trim())),
    ].sort();

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Lock promotions and all coupons tied to requested coupons/promotions in deterministic ID order.
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Promotion"
          WHERE "organizationId" = ${organizationId}
            AND "id" = ANY(${requestedPromotionIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Coupon"
          WHERE "organizationId" = ${organizationId}
            AND (
              "id" = ANY(${requestedCouponIds}::text[])
              OR "promotionId" = ANY(${requestedPromotionIds}::text[])
            )
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        // Expire any stale reservations on these locked promotions/coupons first.
        const staleRows = await tx.couponUsage.findMany({
          where: {
            organizationId,
            status: COUPON_USAGE_STATUS.RESERVED,
            expiresAt: { lte: input.now },
            OR: [
              { couponId: { in: requestedCouponIds } },
              { promotionId: { in: requestedPromotionIds } },
            ],
          },
          select: {
            id: true,
            couponId: true,
            promotionId: true,
          },
        });

        if (staleRows.length > 0) {
          await tx.couponUsage.updateMany({
            where: {
              id: { in: staleRows.map((row) => row.id) },
              status: COUPON_USAGE_STATUS.RESERVED,
            },
            data: {
              status: COUPON_USAGE_STATUS.EXPIRED,
              updatedAt: input.now,
            },
          });

          const staleByCoupon = new Map<string, number>();
          const staleByPromotion = new Map<string, number>();
          for (const row of staleRows) {
            staleByCoupon.set(
              row.couponId,
              (staleByCoupon.get(row.couponId) ?? 0) + 1,
            );
            staleByPromotion.set(
              row.promotionId,
              (staleByPromotion.get(row.promotionId) ?? 0) + 1,
            );
          }

          for (const [couponId, count] of [...staleByCoupon.entries()].sort(
            (a, b) => a[0].localeCompare(b[0]),
          )) {
            await tx.coupon.update({
              where: { id: couponId },
              data: {
                reservedCount: { decrement: count },
                version: { increment: 1 },
                updatedAt: input.now,
              },
            });
          }

          for (const [promotionId, count] of [
            ...staleByPromotion.entries(),
          ].sort((a, b) => a[0].localeCompare(b[0]))) {
            await tx.promotion.update({
              where: { id: promotionId },
              data: {
                reservedCount: { decrement: count },
                version: { increment: 1 },
                updatedAt: input.now,
              },
            });
          }
        }

        const [couponRecords, promotionRecords] = await Promise.all([
          tx.coupon.findMany({
            where: {
              organizationId,
              id: { in: requestedCouponIds },
            },
          }),
          tx.promotion.findMany({
            where: {
              organizationId,
              id: { in: requestedPromotionIds },
            },
            include: {
              branchScopes: true,
            },
          }),
        ]);

        const couponById = new Map(couponRecords.map((c) => [c.id, { ...c }]));
        const promotionById = new Map(
          promotionRecords.map((p) => [p.id, { ...p }]),
        );

        const campaignIds = [
          ...new Set(
            promotionRecords
              .map((p) => p.campaignId)
              .filter((id): id is string => id !== null),
          ),
        ];
        const campaignRecords =
          campaignIds.length > 0
            ? await tx.campaign.findMany({
                where: {
                  organizationId,
                  id: { in: campaignIds },
                },
              })
            : [];
        const campaignById = new Map(campaignRecords.map((c) => [c.id, c]));

        const createdOrExisting: CouponUsage[] = [];

        for (const item of sortedItems) {
          const existingUsage = await tx.couponUsage.findUnique({
            where: {
              couponId_reservationKey: {
                couponId: item.couponId,
                reservationKey: item.reservationKey,
              },
            },
          });

          if (existingUsage) {
            if (existingUsage.organizationId !== organizationId) {
              throw new CouponReservationConflictError(
                'Coupon reservation belongs to a different organization.',
              );
            }
            if (
              existingUsage.status === COUPON_USAGE_STATUS.RESERVED ||
              existingUsage.status === COUPON_USAGE_STATUS.REDEEMED
            ) {
              createdOrExisting.push(
                PrismaCouponUsageMapper.toDomain(existingUsage),
              );
              continue;
            }
            throw new CouponReservationConflictError(
              `Reservation key "${item.reservationKey}" for coupon "${item.couponId}" cannot be reused after ${existingUsage.status}.`,
            );
          }

          const coupon = couponById.get(item.couponId);
          if (!coupon) {
            throw new CouponNotFoundError(item.couponId);
          }

          const promotion = promotionById.get(coupon.promotionId);
          if (!promotion) {
            throw new PromotionNotFoundError(coupon.promotionId);
          }

          if (coupon.status !== COUPON_STATUS.ENABLED) {
            throw new CouponReservationConflictError(
              `Coupon "${coupon.code}" is not enabled.`,
            );
          }

          if (coupon.branchId !== null && coupon.branchId !== item.branchId) {
            throw new CouponReservationConflictError(
              `Coupon "${coupon.code}" is not valid for branch "${item.branchId}".`,
            );
          }

          if (
            (coupon.startsAt !== null &&
              input.now.getTime() < coupon.startsAt.getTime()) ||
            (coupon.endsAt !== null &&
              input.now.getTime() >= coupon.endsAt.getTime())
          ) {
            throw new CouponReservationConflictError(
              `Coupon "${coupon.code}" is outside its validity schedule.`,
            );
          }

          if (
            coupon.maxTotalUses !== null &&
            coupon.reservedCount + coupon.redeemedCount >= coupon.maxTotalUses
          ) {
            throw new CouponUsageLimitExceededError(
              `Coupon "${coupon.code}" has reached its maximum usage capacity.`,
            );
          }

          if (promotion.status !== PROMOTION_STATUS.ENABLED) {
            throw new CouponReservationConflictError(
              `Promotion "${promotion.id}" is not enabled.`,
            );
          }

          if (
            input.now.getTime() < promotion.startsAt.getTime() ||
            input.now.getTime() >= promotion.endsAt.getTime()
          ) {
            throw new CouponReservationConflictError(
              `Promotion "${promotion.id}" is outside its validity schedule.`,
            );
          }

          const branchAllowed =
            promotion.scopeType ===
              EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES ||
            promotion.branchScopes.some((s) => s.branchId === item.branchId);
          if (!branchAllowed) {
            throw new CouponReservationConflictError(
              `Promotion "${promotion.id}" does not cover branch "${item.branchId}".`,
            );
          }

          if (promotion.campaignId !== null) {
            const campaign = campaignById.get(promotion.campaignId);
            if (
              !campaign ||
              campaign.status !== 'ENABLED' ||
              input.now.getTime() < campaign.startsAt.getTime() ||
              input.now.getTime() >= campaign.endsAt.getTime()
            ) {
              throw new CouponReservationConflictError(
                `Campaign "${promotion.campaignId}" for promotion "${promotion.id}" is not operational.`,
              );
            }
          }

          if (
            promotion.maxTotalApplications !== null &&
            promotion.reservedCount + promotion.redeemedCount >=
              promotion.maxTotalApplications
          ) {
            throw new CouponUsageLimitExceededError(
              `Promotion "${promotion.id}" has reached its maximum application capacity.`,
            );
          }

          if (
            coupon.maxUsesPerCustomer !== null ||
            promotion.maxApplicationsPerCustomer !== null
          ) {
            if (!item.customerId) {
              throw new CouponReservationConflictError(
                `Authenticated customer identity is required to reserve coupon "${coupon.code}".`,
              );
            }

            if (coupon.maxUsesPerCustomer !== null) {
              const customerCouponUsageCount = await tx.couponUsage.count({
                where: {
                  organizationId,
                  couponId: coupon.id,
                  customerId: item.customerId,
                  OR: [
                    { status: COUPON_USAGE_STATUS.REDEEMED },
                    {
                      status: COUPON_USAGE_STATUS.RESERVED,
                      expiresAt: { gt: input.now },
                    },
                  ],
                },
              });

              if (customerCouponUsageCount >= coupon.maxUsesPerCustomer) {
                throw new CouponUsageLimitExceededError(
                  `Customer usage limit reached for coupon "${coupon.code}".`,
                );
              }
            }

            if (promotion.maxApplicationsPerCustomer !== null) {
              const customerPromoUsageCount = await tx.couponUsage.count({
                where: {
                  organizationId,
                  promotionId: promotion.id,
                  customerId: item.customerId,
                  OR: [
                    { status: COUPON_USAGE_STATUS.REDEEMED },
                    {
                      status: COUPON_USAGE_STATUS.RESERVED,
                      expiresAt: { gt: input.now },
                    },
                  ],
                },
              });

              if (
                customerPromoUsageCount >= promotion.maxApplicationsPerCustomer
              ) {
                throw new CouponUsageLimitExceededError(
                  `Customer application limit reached for promotion "${promotion.id}".`,
                );
              }
            }
          }

          const domainUsage = CouponUsage.reserve({
            organizationId,
            branchId: item.branchId,
            promotionId: promotion.id,
            couponId: coupon.id,
            customerId: item.customerId,
            reservationKey: item.reservationKey,
            referenceType: item.referenceType,
            referenceId: item.referenceId,
            expiresAt: item.expiresAt,
            now: input.now,
          });

          const created = await tx.couponUsage.create({
            data: {
              id: domainUsage.id,
              organizationId: domainUsage.organizationId,
              promotionId: domainUsage.promotionId,
              couponId: domainUsage.couponId,
              branchId: domainUsage.branchId,
              customerId: domainUsage.customerId,
              reservationKey: domainUsage.reservationKey,
              referenceType: domainUsage.referenceType,
              referenceId: domainUsage.referenceId,
              status: domainUsage.status,
              reservedAt: domainUsage.reservedAt,
              expiresAt: domainUsage.expiresAt,
              redeemedAt: domainUsage.redeemedAt,
              releasedAt: domainUsage.releasedAt,
              releaseReason: domainUsage.releaseReason,
              discountAmountInToman: null,
              createdAt: input.now,
              updatedAt: input.now,
            },
          });

          await tx.coupon.update({
            where: { id: coupon.id },
            data: {
              reservedCount: { increment: 1 },
              version: { increment: 1 },
              updatedAt: input.now,
            },
          });
          coupon.reservedCount += 1;

          await tx.promotion.update({
            where: { id: promotion.id },
            data: {
              reservedCount: { increment: 1 },
              version: { increment: 1 },
              updatedAt: input.now,
            },
          });
          promotion.reservedCount += 1;

          createdOrExisting.push(PrismaCouponUsageMapper.toDomain(created));
        }

        return createdOrExisting;
      });
    } catch (error) {
      if (
        error instanceof CouponNotFoundError ||
        error instanceof PromotionNotFoundError ||
        error instanceof CouponReservationConflictError ||
        error instanceof CouponUsageLimitExceededError
      ) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  async confirmRedemptionsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly referenceId?: string | null;
    readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]> {
    const organizationId = input.organizationId.trim();
    const reservationKey = input.reservationKey.trim();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const lockedUsages = await tx.$queryRaw<
          Array<{
            id: string;
            couponId: string;
            promotionId: string;
            status: CouponUsageStatus;
            expiresAt: Date;
          }>
        >`
          SELECT "id", "couponId", "promotionId", "status", "expiresAt"
          FROM "CouponUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "couponId" ASC
          FOR UPDATE
        `;

        if (lockedUsages.length === 0) {
          throw new CouponReservationNotFoundError(reservationKey);
        }

        const couponIds = [
          ...new Set(lockedUsages.map((u) => u.couponId)),
        ].sort();
        const promotionIds = [
          ...new Set(lockedUsages.map((u) => u.promotionId)),
        ].sort();

        if (
          lockedUsages.some(
            (u) =>
              u.status === COUPON_USAGE_STATUS.RELEASED ||
              u.status === COUPON_USAGE_STATUS.EXPIRED ||
              (u.status === COUPON_USAGE_STATUS.RESERVED &&
                u.expiresAt.getTime() <= input.now.getTime()),
          )
        ) {
          throw new CouponReservationConflictError(
            `Reservation key "${reservationKey}" has expired or been released and cannot be redeemed.`,
          );
        }

        if (
          lockedUsages.every((u) => u.status === COUPON_USAGE_STATUS.REDEEMED)
        ) {
          const existing = await tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ couponId: 'asc' }],
          });
          return existing.map((r) => PrismaCouponUsageMapper.toDomain(r));
        }

        await tx.$queryRaw`
          SELECT "id" FROM "Promotion"
          WHERE "organizationId" = ${organizationId}
            AND "id" = ANY(${promotionIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id" FROM "Coupon"
          WHERE "organizationId" = ${organizationId}
            AND "id" = ANY(${couponIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        const records = await tx.couponUsage.findMany({
          where: { organizationId, reservationKey },
          orderBy: [{ couponId: 'asc' }],
        });

        const updatedDomains: CouponUsage[] = [];
        for (const record of records) {
          const usage = PrismaCouponUsageMapper.toDomain(record);
          if (usage.status === COUPON_USAGE_STATUS.REDEEMED) {
            updatedDomains.push(usage);
            continue;
          }

          const discountAmount =
            input.discountAmountsByCouponId?.[usage.couponId] ?? null;
          usage.confirmRedemption(input.now, discountAmount);

          const saved = await tx.couponUsage.update({
            where: { id: usage.id },
            data: {
              status: usage.status,
              redeemedAt: usage.redeemedAt,
              referenceId: input.referenceId ?? usage.referenceId,
              discountAmountInToman:
                usage.discountAmount !== null
                  ? BigInt(usage.discountAmount.amountInToman)
                  : null,
              updatedAt: input.now,
            },
          });

          await tx.coupon.update({
            where: { id: usage.couponId },
            data: {
              reservedCount: { decrement: 1 },
              redeemedCount: { increment: 1 },
              version: { increment: 1 },
              updatedAt: input.now,
            },
          });

          await tx.promotion.update({
            where: { id: usage.promotionId },
            data: {
              reservedCount: { decrement: 1 },
              redeemedCount: { increment: 1 },
              version: { increment: 1 },
              updatedAt: input.now,
            },
          });

          updatedDomains.push(PrismaCouponUsageMapper.toDomain(saved));
        }

        return updatedDomains;
      });
    } catch (error) {
      if (
        error instanceof CouponReservationNotFoundError ||
        error instanceof CouponReservationConflictError
      ) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  async releaseReservationsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly reason?: string | null;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]> {
    const organizationId = input.organizationId.trim();
    const reservationKey = input.reservationKey.trim();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const lockedUsages = await tx.$queryRaw<
          Array<{
            id: string;
            couponId: string;
            promotionId: string;
            status: CouponUsageStatus;
          }>
        >`
          SELECT "id", "couponId", "promotionId", "status"
          FROM "CouponUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "couponId" ASC
          FOR UPDATE
        `;

        if (lockedUsages.length === 0) {
          throw new CouponReservationNotFoundError(reservationKey);
        }

        if (
          lockedUsages.some((u) => u.status === COUPON_USAGE_STATUS.REDEEMED)
        ) {
          throw new CouponReservationConflictError(
            `Reservation key "${reservationKey}" has already been redeemed and cannot be released.`,
          );
        }

        const reservedOnes = lockedUsages.filter(
          (u) => u.status === COUPON_USAGE_STATUS.RESERVED,
        );
        if (reservedOnes.length === 0) {
          const existing = await tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ couponId: 'asc' }],
          });
          return existing.map((r) => PrismaCouponUsageMapper.toDomain(r));
        }

        const couponIds = [
          ...new Set(reservedOnes.map((u) => u.couponId)),
        ].sort();
        const promotionIds = [
          ...new Set(reservedOnes.map((u) => u.promotionId)),
        ].sort();

        await tx.$queryRaw`
          SELECT "id" FROM "Promotion"
          WHERE "organizationId" = ${organizationId}
            AND "id" = ANY(${promotionIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id" FROM "Coupon"
          WHERE "organizationId" = ${organizationId}
            AND "id" = ANY(${couponIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        const records = await tx.couponUsage.findMany({
          where: { organizationId, reservationKey },
          orderBy: [{ couponId: 'asc' }],
        });

        const updatedDomains: CouponUsage[] = [];
        for (const record of records) {
          const usage = PrismaCouponUsageMapper.toDomain(record);
          if (usage.status !== COUPON_USAGE_STATUS.RESERVED) {
            updatedDomains.push(usage);
            continue;
          }

          if (usage.isExpiredAt(input.now)) {
            usage.markExpired(input.now);
          } else {
            usage.release(input.now, input.reason ?? null);
          }

          const saved = await tx.couponUsage.update({
            where: { id: usage.id },
            data: {
              status: usage.status,
              releasedAt: usage.releasedAt,
              releaseReason: usage.releaseReason,
              updatedAt: input.now,
            },
          });

          await tx.coupon.update({
            where: { id: usage.couponId },
            data: {
              reservedCount: { decrement: 1 },
              version: { increment: 1 },
              updatedAt: input.now,
            },
          });

          await tx.promotion.update({
            where: { id: usage.promotionId },
            data: {
              reservedCount: { decrement: 1 },
              version: { increment: 1 },
              updatedAt: input.now,
            },
          });

          updatedDomains.push(PrismaCouponUsageMapper.toDomain(saved));
        }

        return updatedDomains;
      });
    } catch (error) {
      if (
        error instanceof CouponReservationNotFoundError ||
        error instanceof CouponReservationConflictError
      ) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  async expireStaleReservations(now: Date): Promise<number> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const staleRows = await tx.$queryRaw<
          Array<{
            id: string;
            couponId: string;
            promotionId: string;
          }>
        >`
          SELECT "id", "couponId", "promotionId"
          FROM "CouponUsage"
          WHERE "status" = 'RESERVED'
            AND "expiresAt" <= ${now}
          ORDER BY "promotionId" ASC, "couponId" ASC, "id" ASC
          FOR UPDATE SKIP LOCKED
        `;

        if (staleRows.length === 0) {
          return 0;
        }

        const promotionCounts = new Map<string, number>();
        const couponCounts = new Map<string, number>();
        for (const row of staleRows) {
          promotionCounts.set(
            row.promotionId,
            (promotionCounts.get(row.promotionId) ?? 0) + 1,
          );
          couponCounts.set(
            row.couponId,
            (couponCounts.get(row.couponId) ?? 0) + 1,
          );
        }

        const promotionIds = [...promotionCounts.keys()].sort();
        const couponIds = [...couponCounts.keys()].sort();

        await tx.$queryRaw`
          SELECT "id" FROM "Promotion"
          WHERE "id" = ANY(${promotionIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id" FROM "Coupon"
          WHERE "id" = ANY(${couponIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        await tx.couponUsage.updateMany({
          where: {
            id: { in: staleRows.map((row) => row.id) },
            status: COUPON_USAGE_STATUS.RESERVED,
          },
          data: {
            status: COUPON_USAGE_STATUS.EXPIRED,
            updatedAt: now,
          },
        });

        for (const couponId of couponIds) {
          const count = couponCounts.get(couponId)!;
          await tx.coupon.update({
            where: { id: couponId },
            data: {
              reservedCount: { decrement: count },
              version: { increment: 1 },
              updatedAt: now,
            },
          });
        }

        for (const promotionId of promotionIds) {
          const count = promotionCounts.get(promotionId)!;
          await tx.promotion.update({
            where: { id: promotionId },
            data: {
              reservedCount: { decrement: count },
              version: { increment: 1 },
              updatedAt: now,
            },
          });
        }

        return staleRows.length;
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findSummaryByCouponId(
    organizationId: string,
    couponId: string,
  ): Promise<CouponUsageSummaryMetrics> {
    const normalizedOrgId = organizationId.trim();
    const normalizedCouponId = couponId.trim();

    try {
      const grouped = await this.prisma.couponUsage.groupBy({
        by: ['status'],
        where: {
          organizationId: normalizedOrgId,
          couponId: normalizedCouponId,
        },
        _count: { _all: true },
        _sum: { discountAmountInToman: true },
      });

      let reservedCount = 0;
      let redeemedCount = 0;
      let releasedCount = 0;
      let expiredCount = 0;
      let totalDiscountGrantedInToman = 0;

      for (const row of grouped) {
        switch (row.status) {
          case COUPON_USAGE_STATUS.RESERVED:
            reservedCount = row._count._all;
            break;
          case COUPON_USAGE_STATUS.REDEEMED:
            redeemedCount = row._count._all;
            totalDiscountGrantedInToman = toSafeInteger(
              row._sum.discountAmountInToman ?? 0n,
              'totalDiscountGrantedInToman',
            );
            break;
          case COUPON_USAGE_STATUS.RELEASED:
            releasedCount = row._count._all;
            break;
          case COUPON_USAGE_STATUS.EXPIRED:
            expiredCount = row._count._all;
            break;
        }
      }

      return {
        couponId: normalizedCouponId,
        reservedCount,
        redeemedCount,
        releasedCount,
        expiredCount,
        totalDiscountGrantedInToman,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findRecordsPageByCouponId(input: {
    readonly organizationId: string;
    readonly couponId: string;
    readonly status?: CouponUsageStatus;
    readonly offset: number;
    readonly limit: number;
  }): Promise<{
    readonly items: readonly CouponUsage[];
    readonly totalItems: number;
  }> {
    const where: Prisma.CouponUsageWhereInput = {
      organizationId: input.organizationId.trim(),
      couponId: input.couponId.trim(),
      ...(input.status !== undefined ? { status: input.status } : {}),
    };

    try {
      const [records, totalItems] = await this.prisma.$transaction([
        this.prisma.couponUsage.findMany({
          where,
          orderBy: [{ reservedAt: 'desc' }, { id: 'asc' }],
          skip: input.offset,
          take: input.limit,
        }),
        this.prisma.couponUsage.count({ where }),
      ]);

      return {
        items: records.map((record) => PrismaCouponUsageMapper.toDomain(record)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
