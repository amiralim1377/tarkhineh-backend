import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { CouponNotFoundError } from '../../application/errors/coupon-not-found.error.js';
import { CouponReservationConflictError } from '../../application/errors/coupon-reservation-conflict.error.js';
import { CouponReservationNotFoundError } from '../../application/errors/coupon-reservation-not-found.error.js';
import { CouponValidationFailedError } from '../../application/errors/coupon-validation-failed.error.js';
import { PromotionNotFoundError } from '../../application/errors/promotion-not-found.error.js';
import type {
  CouponUsageRepository,
  CouponUsageSummaryMetrics,
  PromotionUsageSummaryMetrics,
  ReserveCouponTransactionItem,
  ReserveUsagesTransactionInput,
  ReserveUsagesTransactionResult,
} from '../../application/ports/coupon-usage.repository.port.js';
import { CouponUsage } from '../../domain/entities/coupon-usage.js';
import {
  PROMOTION_USAGE_STATUS,
  PromotionUsage,
} from '../../domain/entities/promotion-usage.js';
import { CouponUsageLimitExceededError } from '../../domain/errors/coupon-usage-limit-exceeded.error.js';
import { PromotionUsageLimitExceededError } from '../../domain/errors/promotion-usage-limit-exceeded.error.js';
import { CAMPAIGN_STATUS } from '../../domain/types/campaign-status.type.js';
import { COUPON_STATUS } from '../../domain/types/coupon-status.type.js';
import {
  COUPON_USAGE_STATUS,
  type CouponUsageStatus,
} from '../../domain/types/coupon-usage-status.type.js';
import { ELIGIBILITY_REJECTION_REASON } from '../../domain/types/eligibility-rejection-reason.type.js';
import { EXECUTION_SCOPE_TYPE } from '../../domain/types/execution-scope-type.type.js';
import { PROMOTION_ACTIVATION_MODE } from '../../domain/types/activation-mode.type.js';
import { PROMOTION_STATUS } from '../../domain/types/promotion-status.type.js';
import { PROMOTION_USAGE_ACTIVATION_CHANNEL } from '../../domain/types/promotion-usage-activation-channel.type.js';
import { CouponCode } from '../../domain/value-objects/coupon-code.vo.js';
import { PrismaCouponUsageMapper } from './mappers/prisma-coupon-usage.mapper.js';
import { PrismaPromotionUsageMapper } from './mappers/prisma-promotion-usage.mapper.js';
import { toSafeInteger } from './mappers/prisma-promotion.mapper.js';

const DEFAULT_EXPIRATION_BATCH_SIZE = 100;

@Injectable()
export class PrismaCouponUsageRepository implements CouponUsageRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async countActiveTotalUsageForCoupons(input: {
    readonly organizationId: string;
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

  async countActiveTotalUsageForPromotions(input: {
    readonly organizationId: string;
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
      const grouped = await this.prisma.promotionUsage.groupBy({
        by: ['promotionId'],
        where: {
          organizationId: input.organizationId.trim(),
          promotionId: { in: promotionIds },
          OR: [
            { status: PROMOTION_USAGE_STATUS.REDEEMED },
            {
              status: PROMOTION_USAGE_STATUS.RESERVED,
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
      const grouped = await this.prisma.promotionUsage.groupBy({
        by: ['promotionId'],
        where: {
          organizationId: input.organizationId.trim(),
          customerId: input.customerId.trim(),
          promotionId: { in: promotionIds },
          OR: [
            { status: PROMOTION_USAGE_STATUS.REDEEMED },
            {
              status: PROMOTION_USAGE_STATUS.RESERVED,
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

  async reserveUsagesAtomically(
    input: ReserveUsagesTransactionInput,
  ): Promise<ReserveUsagesTransactionResult> {
    const organizationId = input.organizationId.trim();
    const branchId = input.branchId.trim();
    const customerId = input.customerId?.trim() || null;
    const reservationKey = input.reservationKey.trim();
    const referenceType = input.referenceType.trim();
    const referenceId = input.referenceId?.trim() || null;

    if (input.applications.length === 0) {
      return { promotionUsages: [], couponUsages: [] };
    }

    const sortedApplications = [...input.applications].sort((a, b) =>
      a.promotionId.localeCompare(b.promotionId),
    );
    const seenPromoIds = new Set<string>();
    for (const app of sortedApplications) {
      const pid = app.promotionId.trim();
      if (seenPromoIds.has(pid)) {
        throw new CouponReservationConflictError(
          `Duplicate promotion "${pid}" in single reservation request.`,
        );
      }
      seenPromoIds.add(pid);
    }

    const requestedPromotionIds = [...seenPromoIds].sort();

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Check existing reservations for this key to discover any locked promotion/coupon IDs too
        const preExistingPromos = await tx.promotionUsage.findMany({
          where: { organizationId, reservationKey },
          select: { promotionId: true, couponId: true },
        });
        const preExistingCoupons = await tx.couponUsage.findMany({
          where: { organizationId, reservationKey },
          select: { promotionId: true, couponId: true },
        });

        const lockPromotionIds = [
          ...new Set([
            ...requestedPromotionIds,
            ...preExistingPromos.map((r) => r.promotionId),
            ...preExistingCoupons.map((r) => r.promotionId),
          ]),
        ].sort();

        // Strict lock hierarchy: Promotion(ASC) -> Coupon(ASC) -> PromotionUsage(ASC) -> CouponUsage(ASC)
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Promotion"
          WHERE "organizationId" = ${organizationId}
            AND "id" = ANY(${lockPromotionIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Coupon"
          WHERE "organizationId" = ${organizationId}
            AND "promotionId" = ANY(${lockPromotionIds}::text[])
          ORDER BY "id" ASC
          FOR UPDATE
        `;

        const existingCouponIds = [
          ...new Set([
            ...preExistingPromos
              .map((r) => r.couponId)
              .filter((id): id is string => id !== null),
            ...preExistingCoupons.map((r) => r.couponId),
          ]),
        ].sort();
        if (existingCouponIds.length > 0) {
          await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "Coupon"
            WHERE "organizationId" = ${organizationId}
              AND "id" = ANY(${existingCouponIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }

        // Lock existing usages for this reservationKey in PromotionUsage -> CouponUsage order
        await tx.$queryRaw`
          SELECT "id"
          FROM "PromotionUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "promotionId" ASC, "id" ASC
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id"
          FROM "CouponUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "couponId" ASC, "id" ASC
          FOR UPDATE
        `;

        // Expire any stale reservations on these locked promotions/coupons first
        await this.expireAndReconcileInLockedTx(tx, {
          promotionIds: lockPromotionIds,
          couponIds: existingCouponIds,
          now: input.now,
        });

        // Load locked promotions, coupons, and campaigns inside transaction
        const [promotionRecords, couponRecords] = await Promise.all([
          tx.promotion.findMany({
            where: {
              organizationId,
              id: { in: lockPromotionIds },
            },
            include: { branchScopes: true },
          }),
          tx.coupon.findMany({
            where: {
              organizationId,
              OR: [
                { promotionId: { in: lockPromotionIds } },
                ...(existingCouponIds.length > 0
                  ? [{ id: { in: existingCouponIds } }]
                  : []),
              ],
            },
          }),
        ]);

        const promotionById = new Map(
          promotionRecords.map((p) => [p.id, { ...p }]),
        );
        const couponsById = new Map(couponRecords.map((c) => [c.id, { ...c }]));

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
                where: { organizationId, id: { in: campaignIds } },
                include: { branchScopes: true },
              })
            : [];
        const campaignById = new Map(campaignRecords.map((c) => [c.id, c]));

        // Resolve requested coupon records inside the locked transaction
        const resolvedCouponByPromoId = new Map<
          string,
          (typeof couponRecords)[number]
        >();
        const usedCouponIds = new Set<string>();

        for (const app of sortedApplications) {
          const promotionId = app.promotionId.trim();
          const promotion = promotionById.get(promotionId);
          if (!promotion) {
            throw new PromotionNotFoundError(promotionId);
          }

          if (
            app.activationChannel === PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON
          ) {
            if (!app.normalizedCouponCode?.trim()) {
              throw new CouponReservationConflictError(
                `Coupon code is required to reserve coupon-activated promotion "${promotionId}".`,
              );
            }
            const normalizedCode = CouponCode.create(
              app.normalizedCouponCode,
            ).value;
            const candidateCoupons = couponRecords.filter(
              (c) =>
                c.code === normalizedCode &&
                c.status !== COUPON_STATUS.ARCHIVED &&
                (c.branchId === null || c.branchId === branchId),
            );
            const matchedCoupon =
              candidateCoupons.find((c) => c.branchId === branchId) ??
              candidateCoupons[0] ??
              null;

            if (!matchedCoupon || matchedCoupon.promotionId !== promotionId) {
              throw new CouponValidationFailedError(
                normalizedCode,
                ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
              );
            }
            if (usedCouponIds.has(matchedCoupon.id)) {
              throw new CouponValidationFailedError(
                normalizedCode,
                ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
              );
            }
            usedCouponIds.add(matchedCoupon.id);
            resolvedCouponByPromoId.set(promotionId, matchedCoupon);
          }
        }

        // Strict idempotency check for existing reservationKey records
        const [existingPromoRows, existingCouponRows] = await Promise.all([
          tx.promotionUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ promotionId: 'asc' }, { id: 'asc' }],
          }),
          tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ couponId: 'asc' }, { id: 'asc' }],
          }),
        ]);

        if (existingPromoRows.length > 0 || existingCouponRows.length > 0) {
          const existingPromos = existingPromoRows.map((r) =>
            PrismaPromotionUsageMapper.toDomain(r),
          );
          const existingCoupons = existingCouponRows.map((r) =>
            PrismaCouponUsageMapper.toDomain(r),
          );

          if (
            existingPromos.some(
              (u) =>
                u.status !== PROMOTION_USAGE_STATUS.RESERVED &&
                u.status !== PROMOTION_USAGE_STATUS.REDEEMED,
            ) ||
            existingCoupons.some(
              (u) =>
                u.status !== COUPON_USAGE_STATUS.RESERVED &&
                u.status !== COUPON_USAGE_STATUS.REDEEMED,
            )
          ) {
            throw new CouponReservationConflictError(
              `Reservation key "${reservationKey}" cannot be reused after expiration or release.`,
            );
          }

          if (existingPromos.length !== sortedApplications.length) {
            throw new CouponReservationConflictError(
              `Reservation key "${reservationKey}" was already used for a different set of promotions.`,
            );
          }

          const expectedCouponApps = sortedApplications.filter(
            (a) =>
              a.activationChannel === PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON,
          );
          if (existingCoupons.length !== expectedCouponApps.length) {
            throw new CouponReservationConflictError(
              `Reservation key "${reservationKey}" was already used with different coupons.`,
            );
          }

          const existingByPromoId = new Map(
            existingPromos.map((u) => [u.promotionId, u]),
          );
          const existingByCouponId = new Map(
            existingCoupons.map((u) => [u.couponId, u]),
          );

          for (const app of sortedApplications) {
            const promoUsage = existingByPromoId.get(app.promotionId.trim());
            const resolvedCoupon = resolvedCouponByPromoId.get(
              app.promotionId.trim(),
            );
            const expectedCouponId = resolvedCoupon?.id ?? null;

            if (
              !promoUsage ||
              !promoUsage.matchesReservationScope({
                organizationId,
                branchId,
                promotionId: app.promotionId.trim(),
                activationChannel: app.activationChannel,
                couponId: expectedCouponId,
                customerId,
                referenceType,
                referenceId,
              })
            ) {
              throw new CouponReservationConflictError(
                `Idempotent replay mismatch for reservation key "${reservationKey}".`,
              );
            }

            if (expectedCouponId !== null) {
              const couponUsage = existingByCouponId.get(expectedCouponId);
              if (
                !couponUsage ||
                !couponUsage.matchesReservationScope({
                  organizationId,
                  branchId,
                  promotionId: app.promotionId.trim(),
                  couponId: expectedCouponId,
                  customerId,
                  referenceType,
                  referenceId,
                })
              ) {
                throw new CouponReservationConflictError(
                  `Idempotent replay coupon scope mismatch for reservation key "${reservationKey}".`,
                );
              }
            }
          }

          return {
            promotionUsages: existingPromos,
            couponUsages: existingCoupons,
          };
        }

        // Fresh reservation: revalidate and insert inside locked transaction
        const createdPromoUsages: PromotionUsage[] = [];
        const createdCouponUsages: CouponUsage[] = [];
        const touchedPromotionIds = new Set<string>();
        const touchedCouponIds = new Set<string>();

        for (const app of sortedApplications) {
          const promotion = promotionById.get(app.promotionId.trim())!;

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

          const channelSupported =
            app.activationChannel ===
            PROMOTION_USAGE_ACTIVATION_CHANNEL.AUTOMATIC
              ? promotion.activationMode ===
                  PROMOTION_ACTIVATION_MODE.AUTOMATIC ||
                promotion.activationMode ===
                  PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON
              : promotion.activationMode === PROMOTION_ACTIVATION_MODE.COUPON ||
                promotion.activationMode ===
                  PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON;
          if (!channelSupported) {
            throw new CouponReservationConflictError(
              `Promotion "${promotion.id}" does not support activation channel "${app.activationChannel}".`,
            );
          }

          const branchAllowed =
            promotion.scopeType ===
              EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES ||
            promotion.branchScopes.some((s) => s.branchId === branchId);
          if (!branchAllowed) {
            throw new CouponReservationConflictError(
              `Promotion "${promotion.id}" does not cover branch "${branchId}".`,
            );
          }

          if (promotion.campaignId !== null) {
            const campaign = campaignById.get(promotion.campaignId);
            const campaignBranchAllowed =
              campaign !== undefined &&
              (campaign.scopeType ===
                EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES ||
                campaign.branchScopes.some((s) => s.branchId === branchId));
            if (
              !campaign ||
              campaign.status !== CAMPAIGN_STATUS.ENABLED ||
              !campaignBranchAllowed ||
              input.now.getTime() < campaign.startsAt.getTime() ||
              input.now.getTime() >= campaign.endsAt.getTime()
            ) {
              throw new CouponReservationConflictError(
                `Campaign "${promotion.campaignId}" for promotion "${promotion.id}" is not operational.`,
              );
            }
          }

          const activePromoTotal = await tx.promotionUsage.count({
            where: {
              organizationId,
              promotionId: promotion.id,
              status: {
                in: [
                  PROMOTION_USAGE_STATUS.RESERVED,
                  PROMOTION_USAGE_STATUS.REDEEMED,
                ],
              },
            },
          });

          if (
            promotion.maxTotalApplications !== null &&
            activePromoTotal >= promotion.maxTotalApplications
          ) {
            throw new PromotionUsageLimitExceededError(
              `Promotion "${promotion.id}" has reached its maximum application capacity.`,
            );
          }

          if (promotion.maxApplicationsPerCustomer !== null) {
            if (!customerId) {
              throw new CouponReservationConflictError(
                `Authenticated customer identity is required to reserve promotion "${promotion.id}".`,
              );
            }

            const customerPromoCount = await tx.promotionUsage.count({
              where: {
                organizationId,
                promotionId: promotion.id,
                customerId,
                status: {
                  in: [
                    PROMOTION_USAGE_STATUS.RESERVED,
                    PROMOTION_USAGE_STATUS.REDEEMED,
                  ],
                },
              },
            });

            if (customerPromoCount >= promotion.maxApplicationsPerCustomer) {
              throw new PromotionUsageLimitExceededError(
                `Customer application limit reached for promotion "${promotion.id}".`,
              );
            }
          }

          const matchedCoupon =
            resolvedCouponByPromoId.get(promotion.id) ?? null;
          if (matchedCoupon) {
            const coupon = couponsById.get(matchedCoupon.id)!;

            if (coupon.status !== COUPON_STATUS.ENABLED) {
              throw new CouponReservationConflictError(
                `Coupon "${coupon.code}" is not enabled.`,
              );
            }

            if (coupon.branchId !== null && coupon.branchId !== branchId) {
              throw new CouponReservationConflictError(
                `Coupon "${coupon.code}" is not valid for branch "${branchId}".`,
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

            const activeCouponTotal = await tx.couponUsage.count({
              where: {
                organizationId,
                couponId: coupon.id,
                status: {
                  in: [
                    COUPON_USAGE_STATUS.RESERVED,
                    COUPON_USAGE_STATUS.REDEEMED,
                  ],
                },
              },
            });

            if (
              coupon.maxTotalUses !== null &&
              activeCouponTotal >= coupon.maxTotalUses
            ) {
              throw new CouponUsageLimitExceededError(
                `Coupon "${coupon.code}" has reached its maximum usage capacity.`,
              );
            }

            if (coupon.maxUsesPerCustomer !== null) {
              if (!customerId) {
                throw new CouponReservationConflictError(
                  `Authenticated customer identity is required to reserve coupon "${coupon.code}".`,
                );
              }

              const customerCouponCount = await tx.couponUsage.count({
                where: {
                  organizationId,
                  couponId: coupon.id,
                  customerId,
                  status: {
                    in: [
                      COUPON_USAGE_STATUS.RESERVED,
                      COUPON_USAGE_STATUS.REDEEMED,
                    ],
                  },
                },
              });

              if (customerCouponCount >= coupon.maxUsesPerCustomer) {
                throw new CouponUsageLimitExceededError(
                  `Customer usage limit reached for coupon "${coupon.code}".`,
                );
              }
            }

            const domainCouponUsage = CouponUsage.reserve({
              organizationId,
              branchId,
              promotionId: promotion.id,
              couponId: coupon.id,
              customerId,
              reservationKey,
              referenceType,
              referenceId,
              expiresAt: input.expiresAt,
              now: input.now,
            });

            const savedCouponUsage = await tx.couponUsage.create({
              data: {
                id: domainCouponUsage.id,
                organizationId: domainCouponUsage.organizationId,
                promotionId: domainCouponUsage.promotionId,
                couponId: domainCouponUsage.couponId,
                branchId: domainCouponUsage.branchId,
                customerId: domainCouponUsage.customerId,
                reservationKey: domainCouponUsage.reservationKey,
                referenceType: domainCouponUsage.referenceType,
                referenceId: domainCouponUsage.referenceId,
                status: domainCouponUsage.status,
                reservedAt: domainCouponUsage.reservedAt,
                expiresAt: domainCouponUsage.expiresAt,
                redeemedAt: domainCouponUsage.redeemedAt,
                releasedAt: domainCouponUsage.releasedAt,
                releaseReason: domainCouponUsage.releaseReason,
                discountAmountInToman: null,
                createdAt: input.now,
                updatedAt: input.now,
              },
            });

            createdCouponUsages.push(
              PrismaCouponUsageMapper.toDomain(savedCouponUsage),
            );
            touchedCouponIds.add(coupon.id);
          }

          const domainPromoUsage = PromotionUsage.reserve({
            organizationId,
            branchId,
            promotionId: promotion.id,
            activationChannel: app.activationChannel,
            couponId: matchedCoupon?.id ?? null,
            customerId,
            reservationKey,
            referenceType,
            referenceId,
            discountAmountInToman: app.discountAmountInToman ?? null,
            expiresAt: input.expiresAt,
            now: input.now,
          });

          const savedPromoUsage = await tx.promotionUsage.create({
            data: {
              id: domainPromoUsage.id,
              organizationId: domainPromoUsage.organizationId,
              promotionId: domainPromoUsage.promotionId,
              branchId: domainPromoUsage.branchId,
              activationChannel: domainPromoUsage.activationChannel,
              couponId: domainPromoUsage.couponId,
              customerId: domainPromoUsage.customerId,
              reservationKey: domainPromoUsage.reservationKey,
              referenceType: domainPromoUsage.referenceType,
              referenceId: domainPromoUsage.referenceId,
              status: domainPromoUsage.status,
              reservedAt: domainPromoUsage.reservedAt,
              expiresAt: domainPromoUsage.expiresAt,
              redeemedAt: domainPromoUsage.redeemedAt,
              releasedAt: domainPromoUsage.releasedAt,
              releaseReason: domainPromoUsage.releaseReason,
              discountAmountInToman:
                domainPromoUsage.discountAmount !== null
                  ? BigInt(domainPromoUsage.discountAmount.amountInToman)
                  : null,
              createdAt: input.now,
              updatedAt: input.now,
            },
          });

          createdPromoUsages.push(
            PrismaPromotionUsageMapper.toDomain(savedPromoUsage),
          );
          touchedPromotionIds.add(promotion.id);
        }

        await this.reconcileCountersInLockedTx(tx, {
          promotionIds: [...touchedPromotionIds].sort(),
          couponIds: [...touchedCouponIds].sort(),
          now: input.now,
        });

        return {
          promotionUsages: createdPromoUsages,
          couponUsages: createdCouponUsages,
        };
      });
    } catch (error) {
      if (
        error instanceof CouponNotFoundError ||
        error instanceof PromotionNotFoundError ||
        error instanceof CouponReservationConflictError ||
        error instanceof CouponUsageLimitExceededError ||
        error instanceof PromotionUsageLimitExceededError ||
        error instanceof CouponValidationFailedError
      ) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  async reserveCouponsAtomically(input: {
    readonly organizationId: string;
    readonly items: readonly ReserveCouponTransactionItem[];
    readonly now: Date;
  }): Promise<readonly CouponUsage[]> {
    if (input.items.length === 0) {
      return [];
    }

    const first = input.items[0];
    const uniqueCouponIds = [
      ...new Set(input.items.map((item) => item.couponId.trim())),
    ];
    for (const item of input.items) {
      if (
        item.reservationKey.trim() !== first.reservationKey.trim() ||
        item.branchId.trim() !== first.branchId.trim() ||
        (item.customerId?.trim() || null) !==
          (first.customerId?.trim() || null) ||
        item.referenceType.trim() !== first.referenceType.trim() ||
        (item.referenceId?.trim() || null) !==
          (first.referenceId?.trim() || null) ||
        item.expiresAt.getTime() !== first.expiresAt.getTime()
      ) {
        throw new CouponReservationConflictError(
          'All coupons in an atomic reservation batch must share reservation scope and expiry.',
        );
      }
    }

    const coupons = await this.prisma.coupon.findMany({
      where: {
        organizationId: input.organizationId.trim(),
        id: { in: uniqueCouponIds },
      },
      select: { id: true, code: true, promotionId: true },
    });
    const couponById = new Map(coupons.map((c) => [c.id, c]));

    const applications = input.items.map((item) => {
      const coupon = couponById.get(item.couponId.trim());
      if (!coupon) {
        throw new CouponNotFoundError(item.couponId);
      }
      return {
        promotionId: item.promotionId.trim(),
        activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON,
        normalizedCouponCode: coupon.code,
      };
    });

    const result = await this.reserveUsagesAtomically({
      organizationId: input.organizationId,
      branchId: first.branchId,
      customerId: first.customerId,
      reservationKey: first.reservationKey,
      referenceType: first.referenceType,
      referenceId: first.referenceId,
      applications,
      expiresAt: first.expiresAt,
      now: input.now,
    });

    return result.couponUsages;
  }

  async confirmRedemptionsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly referenceId?: string | null;
    readonly discountAmountsByPromotionId?: Readonly<Record<string, number>>;
    readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]> {
    const result = await this.confirmAllRedemptionsAtomically(input);
    return result.couponUsages;
  }

  async confirmAllRedemptionsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly referenceId?: string | null;
    readonly discountAmountsByPromotionId?: Readonly<Record<string, number>>;
    readonly discountAmountsByCouponId?: Readonly<Record<string, number>>;
    readonly now: Date;
  }): Promise<ReserveUsagesTransactionResult> {
    const organizationId = input.organizationId.trim();
    const reservationKey = input.reservationKey.trim();

    try {
      return await this.prisma.$transaction(async (tx) => {
        // 1. Pre-query IDs without locks, then acquire strictly ordered locks: Promotion -> Coupon -> PromotionUsage -> CouponUsage
        const [prePromoRows, preCouponRows] = await Promise.all([
          tx.promotionUsage.findMany({
            where: { organizationId, reservationKey },
            select: { promotionId: true, couponId: true },
          }),
          tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            select: { promotionId: true, couponId: true },
          }),
        ]);

        if (prePromoRows.length === 0 && preCouponRows.length === 0) {
          throw new CouponReservationNotFoundError(reservationKey);
        }

        const promotionIds = [
          ...new Set([
            ...prePromoRows.map((r) => r.promotionId),
            ...preCouponRows.map((r) => r.promotionId),
          ]),
        ].sort();
        const couponIds = [
          ...new Set([
            ...prePromoRows
              .map((r) => r.couponId)
              .filter((id): id is string => id !== null),
            ...preCouponRows.map((r) => r.couponId),
          ]),
        ].sort();

        if (promotionIds.length > 0) {
          await tx.$queryRaw`
            SELECT "id" FROM "Promotion"
            WHERE "organizationId" = ${organizationId}
              AND "id" = ANY(${promotionIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }
        if (couponIds.length > 0) {
          await tx.$queryRaw`
            SELECT "id" FROM "Coupon"
            WHERE "organizationId" = ${organizationId}
              AND "id" = ANY(${couponIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }

        await tx.$queryRaw`
          SELECT "id" FROM "PromotionUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "promotionId" ASC, "id" ASC
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id" FROM "CouponUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "couponId" ASC, "id" ASC
          FOR UPDATE
        `;

        const [promoRecords, couponRecords] = await Promise.all([
          tx.promotionUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ promotionId: 'asc' }, { id: 'asc' }],
          }),
          tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ couponId: 'asc' }, { id: 'asc' }],
          }),
        ]);

        if (promoRecords.length === 0 && couponRecords.length === 0) {
          throw new CouponReservationNotFoundError(reservationKey);
        }

        if (input.customerId !== undefined) {
          const expectedCust = input.customerId?.trim() || null;
          if (
            promoRecords.some((r) => (r.customerId ?? null) !== expectedCust) ||
            couponRecords.some((r) => (r.customerId ?? null) !== expectedCust)
          ) {
            throw new CouponReservationConflictError(
              `Customer mismatch for reservation key "${reservationKey}".`,
            );
          }
        }

        const nextRefId = input.referenceId?.trim() || null;
        if (nextRefId !== null) {
          // Once any usage in this reservation is REDEEMED, its confirmed business referenceId is locked
          if (
            promoRecords.some(
              (r) =>
                r.status === PROMOTION_USAGE_STATUS.REDEEMED &&
                r.referenceId !== null &&
                r.referenceId !== nextRefId,
            ) ||
            couponRecords.some(
              (r) =>
                r.status === COUPON_USAGE_STATUS.REDEEMED &&
                r.referenceId !== null &&
                r.referenceId !== nextRefId,
            )
          ) {
            throw new CouponReservationConflictError(
              `Business referenceId mismatch for reservation key "${reservationKey}".`,
            );
          }
        }

        const hasRejectedState =
          promoRecords.some(
            (u) =>
              u.status === PROMOTION_USAGE_STATUS.RELEASED ||
              u.status === PROMOTION_USAGE_STATUS.EXPIRED ||
              (u.status === PROMOTION_USAGE_STATUS.RESERVED &&
                u.expiresAt.getTime() <= input.now.getTime()),
          ) ||
          couponRecords.some(
            (u) =>
              u.status === COUPON_USAGE_STATUS.RELEASED ||
              u.status === COUPON_USAGE_STATUS.EXPIRED ||
              (u.status === COUPON_USAGE_STATUS.RESERVED &&
                u.expiresAt.getTime() <= input.now.getTime()),
          );

        if (hasRejectedState) {
          throw new CouponReservationConflictError(
            `Reservation key "${reservationKey}" has expired or been released and cannot be redeemed.`,
          );
        }

        if (
          promoRecords.every(
            (u) => u.status === PROMOTION_USAGE_STATUS.REDEEMED,
          ) &&
          couponRecords.every((u) => u.status === COUPON_USAGE_STATUS.REDEEMED)
        ) {
          return {
            promotionUsages: promoRecords.map((r) =>
              PrismaPromotionUsageMapper.toDomain(r),
            ),
            couponUsages: couponRecords.map((r) =>
              PrismaCouponUsageMapper.toDomain(r),
            ),
          };
        }

        const updatedPromos: PromotionUsage[] = [];
        for (const record of promoRecords) {
          const usage = PrismaPromotionUsageMapper.toDomain(record);
          if (usage.status === PROMOTION_USAGE_STATUS.REDEEMED) {
            updatedPromos.push(usage);
            continue;
          }
          const discountAmount =
            input.discountAmountsByPromotionId?.[usage.promotionId] ??
            (usage.couponId
              ? input.discountAmountsByCouponId?.[usage.couponId]
              : undefined) ??
            usage.discountAmount?.amountInToman ??
            null;
          usage.confirmRedemption(input.now, discountAmount);

          const saved = await tx.promotionUsage.update({
            where: { id: usage.id },
            data: {
              status: usage.status,
              redeemedAt: usage.redeemedAt,
              referenceId: nextRefId ?? usage.referenceId,
              discountAmountInToman:
                usage.discountAmount !== null
                  ? BigInt(usage.discountAmount.amountInToman)
                  : null,
              updatedAt: input.now,
            },
          });
          updatedPromos.push(PrismaPromotionUsageMapper.toDomain(saved));
        }

        const updatedCoupons: CouponUsage[] = [];
        for (const record of couponRecords) {
          const usage = PrismaCouponUsageMapper.toDomain(record);
          if (usage.status === COUPON_USAGE_STATUS.REDEEMED) {
            updatedCoupons.push(usage);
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
              referenceId: nextRefId ?? usage.referenceId,
              discountAmountInToman:
                usage.discountAmount !== null
                  ? BigInt(usage.discountAmount.amountInToman)
                  : null,
              updatedAt: input.now,
            },
          });
          updatedCoupons.push(PrismaCouponUsageMapper.toDomain(saved));
        }

        await this.reconcileCountersInLockedTx(tx, {
          promotionIds,
          couponIds,
          now: input.now,
        });

        return {
          promotionUsages: updatedPromos,
          couponUsages: updatedCoupons,
        };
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
    readonly customerId?: string | null;
    readonly reason?: string | null;
    readonly now: Date;
  }): Promise<readonly CouponUsage[]> {
    const result = await this.releaseAllReservationsAtomically(input);
    return result.couponUsages;
  }

  async releaseAllReservationsAtomically(input: {
    readonly organizationId: string;
    readonly reservationKey: string;
    readonly customerId?: string | null;
    readonly reason?: string | null;
    readonly now: Date;
  }): Promise<ReserveUsagesTransactionResult> {
    const organizationId = input.organizationId.trim();
    const reservationKey = input.reservationKey.trim();

    try {
      return await this.prisma.$transaction(async (tx) => {
        // 1. Pre-query IDs, then lock strictly in Promotion -> Coupon -> PromotionUsage -> CouponUsage order
        const [prePromoRows, preCouponRows] = await Promise.all([
          tx.promotionUsage.findMany({
            where: { organizationId, reservationKey },
            select: { promotionId: true, couponId: true },
          }),
          tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            select: { promotionId: true, couponId: true },
          }),
        ]);

        if (prePromoRows.length === 0 && preCouponRows.length === 0) {
          throw new CouponReservationNotFoundError(reservationKey);
        }

        const promotionIds = [
          ...new Set([
            ...prePromoRows.map((r) => r.promotionId),
            ...preCouponRows.map((r) => r.promotionId),
          ]),
        ].sort();
        const couponIds = [
          ...new Set([
            ...prePromoRows
              .map((r) => r.couponId)
              .filter((id): id is string => id !== null),
            ...preCouponRows.map((r) => r.couponId),
          ]),
        ].sort();

        if (promotionIds.length > 0) {
          await tx.$queryRaw`
            SELECT "id" FROM "Promotion"
            WHERE "organizationId" = ${organizationId}
              AND "id" = ANY(${promotionIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }
        if (couponIds.length > 0) {
          await tx.$queryRaw`
            SELECT "id" FROM "Coupon"
            WHERE "organizationId" = ${organizationId}
              AND "id" = ANY(${couponIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }

        await tx.$queryRaw`
          SELECT "id" FROM "PromotionUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "promotionId" ASC, "id" ASC
          FOR UPDATE
        `;
        await tx.$queryRaw`
          SELECT "id" FROM "CouponUsage"
          WHERE "organizationId" = ${organizationId}
            AND "reservationKey" = ${reservationKey}
          ORDER BY "couponId" ASC, "id" ASC
          FOR UPDATE
        `;

        const [promoRecords, couponRecords] = await Promise.all([
          tx.promotionUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ promotionId: 'asc' }, { id: 'asc' }],
          }),
          tx.couponUsage.findMany({
            where: { organizationId, reservationKey },
            orderBy: [{ couponId: 'asc' }, { id: 'asc' }],
          }),
        ]);

        if (promoRecords.length === 0 && couponRecords.length === 0) {
          throw new CouponReservationNotFoundError(reservationKey);
        }

        if (input.customerId !== undefined) {
          const expectedCust = input.customerId?.trim() || null;
          if (
            promoRecords.some((r) => (r.customerId ?? null) !== expectedCust) ||
            couponRecords.some((r) => (r.customerId ?? null) !== expectedCust)
          ) {
            throw new CouponReservationConflictError(
              `Customer mismatch for reservation key "${reservationKey}".`,
            );
          }
        }

        if (
          promoRecords.some(
            (u) => u.status === PROMOTION_USAGE_STATUS.REDEEMED,
          ) ||
          couponRecords.some((u) => u.status === COUPON_USAGE_STATUS.REDEEMED)
        ) {
          throw new CouponReservationConflictError(
            `Reservation key "${reservationKey}" has already been redeemed and cannot be released.`,
          );
        }

        const hasReserved =
          promoRecords.some(
            (u) => u.status === PROMOTION_USAGE_STATUS.RESERVED,
          ) ||
          couponRecords.some((u) => u.status === COUPON_USAGE_STATUS.RESERVED);

        if (!hasReserved) {
          return {
            promotionUsages: promoRecords.map((r) =>
              PrismaPromotionUsageMapper.toDomain(r),
            ),
            couponUsages: couponRecords.map((r) =>
              PrismaCouponUsageMapper.toDomain(r),
            ),
          };
        }

        const updatedPromos: PromotionUsage[] = [];
        for (const record of promoRecords) {
          const usage = PrismaPromotionUsageMapper.toDomain(record);
          if (usage.status !== PROMOTION_USAGE_STATUS.RESERVED) {
            updatedPromos.push(usage);
            continue;
          }
          if (usage.isExpiredAt(input.now)) {
            usage.markExpired(input.now);
          } else {
            usage.release(input.now, input.reason ?? null);
          }

          const saved = await tx.promotionUsage.update({
            where: { id: usage.id },
            data: {
              status: usage.status,
              releasedAt: usage.releasedAt,
              releaseReason: usage.releaseReason,
              updatedAt: input.now,
            },
          });
          updatedPromos.push(PrismaPromotionUsageMapper.toDomain(saved));
        }

        const updatedCoupons: CouponUsage[] = [];
        for (const record of couponRecords) {
          const usage = PrismaCouponUsageMapper.toDomain(record);
          if (usage.status !== COUPON_USAGE_STATUS.RESERVED) {
            updatedCoupons.push(usage);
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
          updatedCoupons.push(PrismaCouponUsageMapper.toDomain(saved));
        }

        await this.reconcileCountersInLockedTx(tx, {
          promotionIds,
          couponIds,
          now: input.now,
        });

        return {
          promotionUsages: updatedPromos,
          couponUsages: updatedCoupons,
        };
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

  async expireStaleReservations(
    now: Date,
    batchSize: number = DEFAULT_EXPIRATION_BATCH_SIZE,
  ): Promise<number> {
    const safeBatchSize =
      Number.isSafeInteger(batchSize) && batchSize > 0
        ? Math.min(batchSize, 500)
        : DEFAULT_EXPIRATION_BATCH_SIZE;

    try {
      // Pre-query bounded candidate batch outside row locks so lock order remains strictly Promotion -> Coupon -> PromotionUsage -> CouponUsage
      const [stalePromoCandidates, staleCouponCandidates] = await Promise.all([
        this.prisma.promotionUsage.findMany({
          where: {
            status: PROMOTION_USAGE_STATUS.RESERVED,
            expiresAt: { lte: now },
          },
          select: { promotionId: true, couponId: true },
          orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
          take: safeBatchSize,
        }),
        this.prisma.couponUsage.findMany({
          where: {
            status: COUPON_USAGE_STATUS.RESERVED,
            expiresAt: { lte: now },
          },
          select: { promotionId: true, couponId: true },
          orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
          take: safeBatchSize,
        }),
      ]);

      if (
        stalePromoCandidates.length === 0 &&
        staleCouponCandidates.length === 0
      ) {
        return 0;
      }

      const promotionIds = [
        ...new Set([
          ...stalePromoCandidates.map((r) => r.promotionId),
          ...staleCouponCandidates.map((r) => r.promotionId),
        ]),
      ].sort();
      const couponIds = [
        ...new Set([
          ...stalePromoCandidates
            .map((r) => r.couponId)
            .filter((id): id is string => id !== null),
          ...staleCouponCandidates.map((r) => r.couponId),
        ]),
      ].sort();

      return await this.prisma.$transaction(async (tx) => {
        if (promotionIds.length > 0) {
          await tx.$queryRaw`
            SELECT "id" FROM "Promotion"
            WHERE "id" = ANY(${promotionIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }
        if (couponIds.length > 0) {
          await tx.$queryRaw`
            SELECT "id" FROM "Coupon"
            WHERE "id" = ANY(${couponIds}::text[])
            ORDER BY "id" ASC
            FOR UPDATE
          `;
        }

        const counts = await this.expireAndReconcileInLockedTx(tx, {
          promotionIds,
          couponIds,
          now,
        });

        return counts.expiredCount;
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private async expireAndReconcileInLockedTx(
    tx: Prisma.TransactionClient,
    params: {
      readonly promotionIds: readonly string[];
      readonly couponIds: readonly string[];
      readonly now: Date;
    },
  ): Promise<{ readonly expiredCount: number }> {
    const promoFilter: Prisma.PromotionUsageWhereInput = {
      status: PROMOTION_USAGE_STATUS.RESERVED,
      expiresAt: { lte: params.now },
      OR: [
        ...(params.promotionIds.length > 0
          ? [{ promotionId: { in: [...params.promotionIds] } }]
          : []),
        ...(params.couponIds.length > 0
          ? [{ couponId: { in: [...params.couponIds] } }]
          : []),
      ],
    };

    const couponFilter: Prisma.CouponUsageWhereInput = {
      status: COUPON_USAGE_STATUS.RESERVED,
      expiresAt: { lte: params.now },
      OR: [
        ...(params.promotionIds.length > 0
          ? [{ promotionId: { in: [...params.promotionIds] } }]
          : []),
        ...(params.couponIds.length > 0
          ? [{ couponId: { in: [...params.couponIds] } }]
          : []),
      ],
    };

    if (params.promotionIds.length === 0 && params.couponIds.length === 0) {
      return { expiredCount: 0 };
    }

    const [stalePromoRows, staleCouponRows] = await Promise.all([
      tx.promotionUsage.findMany({
        where: promoFilter,
        select: { id: true, promotionId: true, couponId: true },
        orderBy: [{ promotionId: 'asc' }, { id: 'asc' }],
      }),
      tx.couponUsage.findMany({
        where: couponFilter,
        select: { id: true, promotionId: true, couponId: true },
        orderBy: [{ couponId: 'asc' }, { id: 'asc' }],
      }),
    ]);

    if (stalePromoRows.length === 0 && staleCouponRows.length === 0) {
      return { expiredCount: 0 };
    }

    if (stalePromoRows.length > 0) {
      await tx.promotionUsage.updateMany({
        where: {
          id: { in: stalePromoRows.map((r) => r.id) },
          status: PROMOTION_USAGE_STATUS.RESERVED,
        },
        data: {
          status: PROMOTION_USAGE_STATUS.EXPIRED,
          releasedAt: params.now,
          releaseReason: 'RESERVATION_EXPIRED',
          updatedAt: params.now,
        },
      });
    }

    if (staleCouponRows.length > 0) {
      await tx.couponUsage.updateMany({
        where: {
          id: { in: staleCouponRows.map((r) => r.id) },
          status: COUPON_USAGE_STATUS.RESERVED,
        },
        data: {
          status: COUPON_USAGE_STATUS.EXPIRED,
          releasedAt: params.now,
          releaseReason: 'RESERVATION_EXPIRED',
          updatedAt: params.now,
        },
      });
    }

    const affectedPromoIds = [
      ...new Set([
        ...stalePromoRows.map((r) => r.promotionId),
        ...staleCouponRows.map((r) => r.promotionId),
      ]),
    ].sort();
    const affectedCouponIds = [
      ...new Set([
        ...stalePromoRows
          .map((r) => r.couponId)
          .filter((id): id is string => id !== null),
        ...staleCouponRows.map((r) => r.couponId),
      ]),
    ].sort();

    await this.reconcileCountersInLockedTx(tx, {
      promotionIds: affectedPromoIds,
      couponIds: affectedCouponIds,
      now: params.now,
    });

    return {
      expiredCount: Math.max(stalePromoRows.length, staleCouponRows.length),
    };
  }

  private async reconcileCountersInLockedTx(
    tx: Prisma.TransactionClient,
    params: {
      readonly promotionIds: readonly string[];
      readonly couponIds: readonly string[];
      readonly now: Date;
    },
  ): Promise<void> {
    if (params.couponIds.length > 0) {
      const groupedCoupons = await tx.couponUsage.groupBy({
        by: ['couponId', 'status'],
        where: {
          couponId: { in: [...params.couponIds] },
          status: {
            in: [COUPON_USAGE_STATUS.RESERVED, COUPON_USAGE_STATUS.REDEEMED],
          },
        },
        _count: { _all: true },
      });

      const countsByCouponId = new Map<
        string,
        { reserved: number; redeemed: number }
      >();
      for (const couponId of params.couponIds) {
        countsByCouponId.set(couponId, { reserved: 0, redeemed: 0 });
      }
      for (const row of groupedCoupons) {
        const entry = countsByCouponId.get(row.couponId)!;
        if (row.status === COUPON_USAGE_STATUS.RESERVED) {
          entry.reserved = row._count._all;
        } else if (row.status === COUPON_USAGE_STATUS.REDEEMED) {
          entry.redeemed = row._count._all;
        }
      }

      for (const couponId of [...params.couponIds].sort()) {
        const counts = countsByCouponId.get(couponId)!;
        await tx.coupon.update({
          where: { id: couponId },
          data: {
            reservedCount: counts.reserved,
            redeemedCount: counts.redeemed,
            version: { increment: 1 },
            updatedAt: params.now,
          },
        });
      }
    }

    if (params.promotionIds.length > 0) {
      const groupedPromotions = await tx.promotionUsage.groupBy({
        by: ['promotionId', 'status'],
        where: {
          promotionId: { in: [...params.promotionIds] },
          status: {
            in: [
              PROMOTION_USAGE_STATUS.RESERVED,
              PROMOTION_USAGE_STATUS.REDEEMED,
            ],
          },
        },
        _count: { _all: true },
      });

      const countsByPromoId = new Map<
        string,
        { reserved: number; redeemed: number }
      >();
      for (const promotionId of params.promotionIds) {
        countsByPromoId.set(promotionId, { reserved: 0, redeemed: 0 });
      }
      for (const row of groupedPromotions) {
        const entry = countsByPromoId.get(row.promotionId)!;
        if (row.status === PROMOTION_USAGE_STATUS.RESERVED) {
          entry.reserved = row._count._all;
        } else if (row.status === PROMOTION_USAGE_STATUS.REDEEMED) {
          entry.redeemed = row._count._all;
        }
      }

      for (const promotionId of [...params.promotionIds].sort()) {
        const counts = countsByPromoId.get(promotionId)!;
        await tx.promotion.update({
          where: { id: promotionId },
          data: {
            reservedCount: counts.reserved,
            redeemedCount: counts.redeemed,
            version: { increment: 1 },
            updatedAt: params.now,
          },
        });
      }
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

  async findSummaryByPromotionId(
    organizationId: string,
    promotionId: string,
  ): Promise<PromotionUsageSummaryMetrics> {
    const normalizedOrgId = organizationId.trim();
    const normalizedPromoId = promotionId.trim();

    try {
      const grouped = await this.prisma.promotionUsage.groupBy({
        by: ['status'],
        where: {
          organizationId: normalizedOrgId,
          promotionId: normalizedPromoId,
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
          case PROMOTION_USAGE_STATUS.RESERVED:
            reservedCount = row._count._all;
            break;
          case PROMOTION_USAGE_STATUS.REDEEMED:
            redeemedCount = row._count._all;
            totalDiscountGrantedInToman = toSafeInteger(
              row._sum.discountAmountInToman ?? 0n,
              'totalDiscountGrantedInToman',
            );
            break;
          case PROMOTION_USAGE_STATUS.RELEASED:
            releasedCount = row._count._all;
            break;
          case PROMOTION_USAGE_STATUS.EXPIRED:
            expiredCount = row._count._all;
            break;
        }
      }

      return {
        promotionId: normalizedPromoId,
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
        items: records.map((record) =>
          PrismaCouponUsageMapper.toDomain(record),
        ),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
