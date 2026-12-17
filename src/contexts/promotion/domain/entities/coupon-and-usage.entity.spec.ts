import { describe, expect, it } from 'vitest';
import { InvalidCouponDataError } from '../errors/invalid-coupon-data.error.js';
import { PROMOTION_ACTIVATION_MODE } from '../types/activation-mode.type.js';
import { COUPON_USAGE_STATUS } from '../types/coupon-usage-status.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../types/discount-target-type.type.js';
import { EXECUTION_SCOPE_TYPE } from '../types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';
import { STACKING_MODE } from '../types/stacking-mode.type.js';
import { CouponUsage } from './coupon-usage.entity.js';
import { Coupon } from './coupon.entity.js';
import {
  PROMOTION_USAGE_STATUS,
  PromotionUsage,
} from './promotion-usage.entity.js';
import { Promotion } from './promotion.entity.js';
import { PROMOTION_USAGE_ACTIVATION_CHANNEL } from '../types/promotion-usage-activation-channel.type.js';
import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';

describe('Coupon and CouponUsage Entities', () => {
  const startsAt = new Date('2026-07-01T00:00:00.000Z');
  const endsAt = new Date('2026-08-01T00:00:00.000Z');

  it('normalizes coupon codes (trim + uppercase) and validates compatibility with parent promotion', () => {
    const promo = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Coupon Promo',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['b1'],
      startsAt,
      endsAt,
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1500,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    const coupon = Coupon.create({
      organizationId: 'org-1',
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: 'b1',
      code: '  tarkhineh_20  ',
      maxTotalUses: 100,
      maxUsesPerCustomer: 1,
      now: startsAt,
    });

    expect(coupon.code.value).toBe('TARKHINEH_20');
    expect(() => coupon.assertCompatibleWithPromotion(promo)).not.toThrow();

    const outsideBranchCoupon = Coupon.create({
      organizationId: 'org-1',
      promotionId: promo.id,
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: 'b2',
      code: 'BRANCH2ONLY',
    });
    expect(() =>
      outsideBranchCoupon.assertCompatibleWithPromotion(promo),
    ).toThrow(InvalidCouponDataError);
  });

  it('rejects malformed coupon codes', () => {
    expect(() =>
      Coupon.create({
        organizationId: 'org-1',
        promotionId: 'promo-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        code: 'ab',
      }),
    ).toThrow(InvalidCouponDataError);

    expect(() =>
      Coupon.create({
        organizationId: 'org-1',
        promotionId: 'promo-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        code: 'BAD CODE!',
      }),
    ).toThrow(InvalidCouponDataError);
  });

  it('transitions CouponUsage cleanly across RESERVED -> REDEEMED / RELEASED / EXPIRED', () => {
    const reservedAt = new Date('2026-07-05T10:00:00.000Z');
    const expiresAt = new Date('2026-07-05T10:15:00.000Z');

    const usage1 = CouponUsage.reserve({
      organizationId: 'org-1',
      branchId: 'b1',
      promotionId: 'promo-1',
      couponId: 'coupon-1',
      customerId: 'cust-1',
      reservationKey: 'ord-1',
      referenceType: 'ORDER_QUOTE',
      expiresAt,
      now: reservedAt,
    });

    usage1.confirmRedemption(new Date('2026-07-05T10:02:00.000Z'), 50_000);
    expect(usage1.status).toBe(COUPON_USAGE_STATUS.REDEEMED);
    expect(usage1.discountAmount?.amountInToman).toBe(50_000);
    expect(() => usage1.release(new Date('2026-07-05T10:03:00.000Z'))).toThrow(
      InvalidCouponDataError,
    );

    const usage2 = CouponUsage.reserve({
      organizationId: 'org-1',
      branchId: 'b1',
      promotionId: 'promo-1',
      couponId: 'coupon-1',
      customerId: 'cust-1',
      reservationKey: 'ord-2',
      referenceType: 'ORDER_QUOTE',
      expiresAt,
      now: reservedAt,
    });
    usage2.release(new Date('2026-07-05T10:01:00.000Z'), 'PAYMENT_CANCELLED');
    expect(usage2.status).toBe(COUPON_USAGE_STATUS.RELEASED);
    expect(usage2.releaseReason).toBe('PAYMENT_CANCELLED');
  });

  it('tracks PromotionUsage across AUTOMATIC and COUPON channels and checks exact idempotency scope', () => {
    const reservedAt = new Date('2026-07-05T10:00:00.000Z');
    const expiresAt = new Date('2026-07-05T10:15:00.000Z');

    const autoUsage = PromotionUsage.reserve({
      organizationId: 'org-1',
      branchId: 'b1',
      promotionId: 'promo-auto-1',
      activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.AUTOMATIC,
      couponId: null,
      customerId: 'cust-1',
      reservationKey: 'price-quote:q-1',
      referenceType: 'PRICE_QUOTE',
      referenceId: 'q-1',
      expiresAt,
      now: reservedAt,
    });

    expect(autoUsage.couponId).toBeNull();
    expect(autoUsage.status).toBe(PROMOTION_USAGE_STATUS.RESERVED);
    expect(
      autoUsage.matchesReservationScope({
        organizationId: 'org-1',
        branchId: 'b1',
        promotionId: 'promo-auto-1',
        activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.AUTOMATIC,
        couponId: null,
        customerId: 'cust-1',
        referenceType: 'PRICE_QUOTE',
        referenceId: 'q-1',
      }),
    ).toBe(true);
    expect(
      autoUsage.matchesReservationScope({
        organizationId: 'org-1',
        branchId: 'b2',
        promotionId: 'promo-auto-1',
        activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.AUTOMATIC,
        couponId: null,
        customerId: 'cust-1',
        referenceType: 'PRICE_QUOTE',
        referenceId: 'q-1',
      }),
    ).toBe(false);

    expect(() =>
      PromotionUsage.reserve({
        organizationId: 'org-1',
        branchId: 'b1',
        promotionId: 'promo-coupon-1',
        activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON,
        couponId: null,
        customerId: 'cust-1',
        reservationKey: 'k-bad',
        referenceType: 'PRICE_QUOTE',
        expiresAt,
        now: reservedAt,
      }),
    ).toThrow(InvalidPromotionDataError);

    expect(() =>
      PromotionUsage.reserve({
        organizationId: 'org-1',
        branchId: 'b1',
        promotionId: 'promo-auto-1',
        activationChannel: PROMOTION_USAGE_ACTIVATION_CHANNEL.AUTOMATIC,
        couponId: 'coupon-unexpected',
        customerId: 'cust-1',
        reservationKey: 'k-bad-2',
        referenceType: 'PRICE_QUOTE',
        expiresAt,
        now: reservedAt,
      }),
    ).toThrow(InvalidPromotionDataError);
  });
});
