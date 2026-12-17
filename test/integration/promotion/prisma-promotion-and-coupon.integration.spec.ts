import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CouponCodeAlreadyExistsError } from '../../../src/contexts/promotion/application/errors/coupon-code-already-exists.error.js';
import { PromotionConcurrencyConflictError } from '../../../src/contexts/promotion/application/errors/promotion-concurrency-conflict.error.js';
import { Campaign } from '../../../src/contexts/promotion/domain/entities/campaign.entity.js';
import { Coupon } from '../../../src/contexts/promotion/domain/entities/coupon.entity.js';
import { Promotion } from '../../../src/contexts/promotion/domain/entities/promotion.entity.js';
import { CouponUsageLimitExceededError } from '../../../src/contexts/promotion/domain/errors/coupon-usage-limit-exceeded.error.js';
import { PROMOTION_ACTIVATION_MODE } from '../../../src/contexts/promotion/domain/types/activation-mode.type.js';
import { COUPON_USAGE_STATUS } from '../../../src/contexts/promotion/domain/types/coupon-usage-status.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../../../src/contexts/promotion/domain/types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_REFERENCE_TYPE } from '../../../src/contexts/promotion/domain/types/discount-target-reference-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../../../src/contexts/promotion/domain/types/discount-target-type.type.js';
import { EXECUTION_SCOPE_TYPE } from '../../../src/contexts/promotion/domain/types/execution-scope-type.type.js';
import { FIXED_DISCOUNT_APPLICATION_BASIS } from '../../../src/contexts/promotion/domain/types/fixed-discount-application-basis.type.js';
import { PROMOTION_OWNER_TYPE } from '../../../src/contexts/promotion/domain/types/owner-type.type.js';
import { STACKING_MODE } from '../../../src/contexts/promotion/domain/types/stacking-mode.type.js';
import { PrismaCampaignRepository } from '../../../src/contexts/promotion/infrastructure/persistence/prisma-campaign.repository.js';
import { PrismaCouponUsageRepository } from '../../../src/contexts/promotion/infrastructure/persistence/prisma-coupon-usage.repository.js';
import { PrismaCouponRepository } from '../../../src/contexts/promotion/infrastructure/persistence/prisma-coupon.repository.js';
import { PrismaPromotionRepository } from '../../../src/contexts/promotion/infrastructure/persistence/prisma-promotion.repository.js';
import { BranchPricingPolicy } from '../../../src/contexts/pricing/domain/entities/branch-pricing-policy.entity.js';
import { PricingCalculationDomainService } from '../../../src/contexts/pricing/domain/services/pricing-calculation.domain-service.js';
import { FULFILLMENT_TYPE } from '../../../src/contexts/pricing/domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../../src/contexts/pricing/domain/types/price-quote-status.type.js';
import { QUOTE_PURPOSE } from '../../../src/contexts/pricing/domain/types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../../../src/contexts/pricing/domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../../src/contexts/pricing/domain/types/tax-calculation-basis.type.js';
import { PrismaPriceQuoteRepository } from '../../../src/contexts/pricing/infrastructure/persistence/prisma-price-quote.repository.js';
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();

describe('Promotion & Pricing Quote Persistence (PostgreSQL Integration)', () => {
  let prisma: PrismaClient;
  let campaignRepo: PrismaCampaignRepository;
  let promotionRepo: PrismaPromotionRepository;
  let couponRepo: PrismaCouponRepository;
  let couponUsageRepo: PrismaCouponUsageRepository;
  let priceQuoteRepo: PrismaPriceQuoteRepository;

  const start = new Date('2026-07-01T00:00:00.000Z');
  const end = new Date('2026-08-01T00:00:00.000Z');
  const now = new Date('2026-07-15T12:00:00.000Z');

  beforeEach(() => {
    prisma = infrastructure.database.client;
    const prismaService = prisma as unknown as PrismaService;
    campaignRepo = new PrismaCampaignRepository(prismaService);
    promotionRepo = new PrismaPromotionRepository(prismaService);
    couponRepo = new PrismaCouponRepository(prismaService);
    couponUsageRepo = new PrismaCouponUsageRepository(prismaService);
    priceQuoteRepo = new PrismaPriceQuoteRepository(prismaService);
  });

  it('persists Campaign, Promotion, Coupon, detects optimistic concurrency conflicts, and enforces scoped code uniqueness across org-wide vs branch coupons', async () => {
    const orgId = randomUUID();
    const branch1 = randomUUID();
    const branch2 = randomUUID();

    const campaign = Campaign.create({
      organizationId: orgId,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Summer Campaign',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: [branch1, branch2],
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      now: start,
    });

    const promo = Promotion.create({
      organizationId: orgId,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      campaignId: campaign.id,
      name: '20% Off Category',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: [branch1, branch2],
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.CATEGORY,
      targetReferences: [
        {
          referenceType: DISCOUNT_TARGET_REFERENCE_TYPE.MENU_CATEGORY,
          referenceId: randomUUID(),
        },
      ],
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 2000,
      maxDiscountAmountInToman: 80_000,
      priority: 200,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    infrastructure.cleanup.add(async () => {
      await prisma.couponUsage.deleteMany({ where: { organizationId: orgId } });
      await prisma.coupon.deleteMany({ where: { organizationId: orgId } });
      await prisma.promotion.deleteMany({ where: { organizationId: orgId } });
      await prisma.campaign.deleteMany({ where: { organizationId: orgId } });
    });

    await campaignRepo.save(campaign);
    await promotionRepo.save(promo);

    // Optimistic locking check on Campaign
    const copy1 = await campaignRepo.findById(orgId, campaign.id);
    const copy2 = await campaignRepo.findById(orgId, campaign.id);
    expect(copy1).not.toBeNull();
    expect(copy2).not.toBeNull();
    copy1!.pause(now);
    await campaignRepo.update(copy1!);
    copy2!.enable(now);
    await expect(campaignRepo.update(copy2!)).rejects.toThrow(
      PromotionConcurrencyConflictError,
    );

    // Scoped code uniqueness: same code allowed separately in branch1 and branch2
    const cB1 = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: branch1,
      code: 'LOCAL10',
      now: start,
    });
    const cB2 = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: branch2,
      code: 'local10',
      now: start,
    });
    await couponRepo.save(cB1);
    await couponRepo.save(cB2);

    // Duplicate in same branch rejected
    const cB1Dup = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: branch1,
      code: 'LOCAL10',
      now: start,
    });
    await expect(couponRepo.save(cB1Dup)).rejects.toThrow(
      CouponCodeAlreadyExistsError,
    );

    // Org-wide coupon with same code colliding with branch coupon is rejected atomically
    const cOrgWideConflict = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: null,
      code: 'LOCAL10',
      now: start,
    });
    await expect(couponRepo.save(cOrgWideConflict)).rejects.toThrow(
      CouponCodeAlreadyExistsError,
    );

    // Org-wide coupon then blocks any branch coupon of the same code
    const cOrgGlobal = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: null,
      code: 'GLOBAL20',
      now: start,
    });
    await couponRepo.save(cOrgGlobal);

    const cBranchConflict = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: branch1,
      code: 'GLOBAL20',
      now: start,
    });
    await expect(couponRepo.save(cBranchConflict)).rejects.toThrow(
      CouponCodeAlreadyExistsError,
    );
  });

  it('prevents concurrent race condition bypass on Coupon maxTotalUses=1, handles idempotency, release, redemption, and in-tx stale reservation expiration', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();

    const promo = Promotion.create({
      organizationId: orgId,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Limited Flash Coupon',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: [branchId],
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
      fixedAmountInToman: 50_000,
      applicationBasis: FIXED_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    const coupon = Coupon.create({
      organizationId: orgId,
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId,
      code: 'FLASH1',
      maxTotalUses: 1,
      maxUsesPerCustomer: 1,
      now: start,
    });

    infrastructure.cleanup.add(async () => {
      await prisma.couponUsage.deleteMany({ where: { organizationId: orgId } });
      await prisma.coupon.deleteMany({ where: { organizationId: orgId } });
      await prisma.promotion.deleteMany({ where: { organizationId: orgId } });
    });

    await promotionRepo.save(promo);
    await couponRepo.save(coupon);

    const expiresAt = new Date(now.getTime() + 60_000);

    // 5 parallel callers compete for the single slot (maxTotalUses = 1)
    const outcomes = await Promise.allSettled(
      ['cust-1', 'cust-2', 'cust-3', 'cust-4', 'cust-5'].map(
        (customerId, idx) =>
          couponUsageRepo.reserveCouponsAtomically({
            organizationId: orgId,
            now,
            items: [
              {
                couponId: coupon.id,
                promotionId: promo.id,
                branchId,
                customerId,
                reservationKey: `order-race-${idx}`,
                referenceType: 'ORDER_CHECKOUT',
                referenceId: `order-race-${idx}`,
                expiresAt,
              },
            ],
          }),
      ),
    );

    const fulfilled = outcomes.filter((o) => o.status === 'fulfilled');
    const rejected = outcomes.filter((o) => o.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(CouponUsageLimitExceededError);
    }

    const winningUsage = fulfilled[0].value[0];

    // Idempotent retry of the winning reservationKey returns existing usage cleanly
    const idempotentRetry = await couponUsageRepo.reserveCouponsAtomically({
      organizationId: orgId,
      now,
      items: [
        {
          couponId: coupon.id,
          promotionId: promo.id,
          branchId,
          customerId: winningUsage.customerId,
          reservationKey: winningUsage.reservationKey,
          referenceType: 'ORDER_CHECKOUT',
          referenceId: winningUsage.reservationKey,
          expiresAt,
        },
      ],
    });
    expect(idempotentRetry[0].id).toBe(winningUsage.id);

    // Advance clock past expiresAt: a new reservation automatically expires the stale lock in-tx and claims the freed slot!
    const afterExpiry = new Date(expiresAt.getTime() + 1_000);
    const secondExpires = new Date(afterExpiry.getTime() + 60_000);
    const nextClaim = await couponUsageRepo.reserveCouponsAtomically({
      organizationId: orgId,
      now: afterExpiry,
      items: [
        {
          couponId: coupon.id,
          promotionId: promo.id,
          branchId,
          customerId: 'cust-99',
          reservationKey: 'order-after-expiry',
          referenceType: 'ORDER_CHECKOUT',
          referenceId: 'order-after-expiry',
          expiresAt: secondExpires,
        },
      ],
    });
    expect(nextClaim).toHaveLength(1);

    // Release -> slot freed again -> another customer reserves -> confirm redemption
    const released = await couponUsageRepo.releaseReservationsAtomically({
      organizationId: orgId,
      reservationKey: 'order-after-expiry',
      reason: 'CHECKOUT_CANCELLED',
      now: new Date(afterExpiry.getTime() + 2_000),
    });
    expect(released[0].status).toBe(COUPON_USAGE_STATUS.RELEASED);

    const finalReserveTime = new Date(afterExpiry.getTime() + 5_000);
    await couponUsageRepo.reserveCouponsAtomically({
      organizationId: orgId,
      now: finalReserveTime,
      items: [
        {
          couponId: coupon.id,
          promotionId: promo.id,
          branchId,
          customerId: 'cust-final',
          reservationKey: 'order-final',
          referenceType: 'ORDER_CHECKOUT',
          referenceId: 'order-final',
          expiresAt: new Date(finalReserveTime.getTime() + 60_000),
        },
      ],
    });

    const redeemed = await couponUsageRepo.confirmRedemptionsAtomically({
      organizationId: orgId,
      reservationKey: 'order-final',
      referenceId: 'confirmed-order-id',
      discountAmountsByCouponId: { [coupon.id]: 50_000 },
      now: new Date(finalReserveTime.getTime() + 10_000),
    });
    expect(redeemed[0].status).toBe(COUPON_USAGE_STATUS.REDEEMED);
    expect(redeemed[0].discountAmount?.amountInToman).toBe(50_000);

    const reloadedCoupon = await couponRepo.findById(orgId, coupon.id);
    expect(reloadedCoupon?.reservedCount).toBe(0);
    expect(reloadedCoupon?.redeemedCount).toBe(1);
    const summary = await couponUsageRepo.findSummaryByCouponId(orgId, coupon.id);
    expect(summary.redeemedCount).toBe(1);
    expect(summary.expiredCount).toBe(1);
    expect(summary.releasedCount).toBe(1);
    expect(summary.totalDiscountGrantedInToman).toBe(50_000);
  });

  it('persists and reconstitutes PriceQuote immutable promotion snapshots and line allocations round-trip', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const bmi1 = randomUUID();
    const bmi2 = randomUUID();

    const policy = BranchPricingPolicy.create({
      organizationId: orgId,
      branchId,
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [],
      now,
    });

    const quote = new PricingCalculationDomainService().calculateQuote({
      organizationId: orgId,
      branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      requestedByUserId: 'user-1',
      couponUsageReservationKey: 'ord-snap-1',
      allowNonOrderableItems: false,
      branchPolicy: policy,
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
      lines: [
        {
          branchMenuItemId: bmi1,
          quantity: 2,
          offering: {
            branchMenuItemId: bmi1,
            menuItemId: 'mi-1',
            organizationId: orgId,
            branchId,
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
        {
          branchMenuItemId: bmi2,
          quantity: 1,
          offering: {
            branchMenuItemId: bmi2,
            menuItemId: 'mi-2',
            organizationId: orgId,
            branchId,
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
      discountInstructions: [
        {
          promotionId: 'promo-1',
          promotionName: 'Historical Promo Name',
          promotionVersion: 3,
          campaignId: 'camp-1',
          campaignName: 'Summer Camp',
          activationSource: 'COUPON',
          couponId: 'coupon-1',
          couponCode: 'SNAP20',
          targetType: 'ORDER',
          eligibleBranchMenuItemIds: [bmi1, bmi2],
          effectType: 'PERCENTAGE',
          percentageBps: 1000,
          fixedAmountInToman: null,
          applicationBasis: null,
          maxDiscountAmountInToman: null,
          priority: 100,
          stackingMode: 'COMBINABLE',
          exclusivityGroup: null,
        },
      ],
    });

    infrastructure.cleanup.add(async () => {
      await prisma.priceQuote.deleteMany({ where: { id: quote.id } });
    });

    await priceQuoteRepo.save(quote);

    const loaded = await priceQuoteRepo.findById(quote.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.couponUsageReservationKey).toBe('ord-snap-1');
    expect(loaded?.breakdown.itemsSubtotal.amountInToman).toBe(300_000);
    expect(loaded?.breakdown.orderDiscountsTotal.amountInToman).toBe(30_000);
    expect(loaded?.breakdown.discountedItemsSubtotal.amountInToman).toBe(
      270_000,
    );
    expect(loaded?.breakdown.taxSummary.taxAmount.amountInToman).toBe(24_300);
    expect(loaded?.breakdown.finalTotal.amountInToman).toBe(294_300);
    expect(loaded?.breakdown.appliedPromotions).toHaveLength(1);
    expect(loaded?.breakdown.appliedPromotions[0].promotionName).toBe(
      'Historical Promo Name',
    );
    expect(loaded?.breakdown.appliedPromotions[0].promotionVersion).toBe(3);
    expect(loaded?.breakdown.appliedPromotions[0].couponCode).toBe('SNAP20');
    expect(
      loaded?.breakdown.appliedPromotions[0].lineAllocations.map((a) => ({
        id: a.branchMenuItemId,
        amount: a.allocatedDiscount.amountInToman,
      })),
    ).toEqual([
      { id: bmi1, amount: 20_000 },
      { id: bmi2, amount: 10_000 },
    ]);
  });
});
