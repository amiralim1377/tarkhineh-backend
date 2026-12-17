import { describe, expect, it } from 'vitest';
import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ACTIVATION_MODE } from '../types/activation-mode.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_REFERENCE_TYPE } from '../types/discount-target-reference-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../types/discount-target-type.type.js';
import { EXECUTION_SCOPE_TYPE } from '../types/execution-scope-type.type.js';
import { FIXED_DISCOUNT_APPLICATION_BASIS } from '../types/fixed-discount-application-basis.type.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';
import { STACKING_MODE } from '../types/stacking-mode.type.js';
import { Promotion } from './promotion.entity.js';

describe('Promotion Entity', () => {
  const startsAt = new Date('2026-07-01T00:00:00.000Z');
  const endsAt = new Date('2026-08-01T00:00:00.000Z');

  it('creates standalone automatic category promotion without requiring a campaign', () => {
    const promo = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: '20% Off Pizzas',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt,
      endsAt,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.CATEGORY,
      targetReferences: [
        {
          referenceType: DISCOUNT_TARGET_REFERENCE_TYPE.MENU_CATEGORY,
          referenceId: 'cat-pizza',
        },
      ],
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 2000,
      maxDiscountAmountInToman: 100_000,
      priority: 150,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    expect(promo.campaignId).toBeNull();
    expect(promo.supportsAutomatic()).toBe(true);
    expect(promo.supportsCoupon()).toBe(false);
    expect(promo.effect.percentageBps).toBe(2000);
    expect(promo.effect.maxDiscountAmount?.amountInToman).toBe(100_000);
  });

  it('rejects branch-specific target references inside ALL_ORGANIZATION_BRANCHES promotions', () => {
    expect(() =>
      Promotion.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        name: 'Invalid Scope Target',
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt,
        endsAt,
        activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        targetType: DISCOUNT_TARGET_TYPE.PRODUCT,
        targetReferences: [
          {
            referenceType: DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_ITEM,
            referenceId: 'bmi-1',
          },
        ],
        effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 1000,
        stackingMode: STACKING_MODE.COMBINABLE,
      }),
    ).toThrow(InvalidPromotionDataError);
  });

  it('validates percentage bounds (1..10000 bps) and fixed amount application basis rules', () => {
    expect(() =>
      Promotion.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: 'branch-1',
        name: 'Over 100%',
        scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
        selectedBranchIds: ['branch-1'],
        startsAt,
        endsAt,
        activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        targetType: DISCOUNT_TARGET_TYPE.ORDER,
        effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 10001,
        stackingMode: STACKING_MODE.COMBINABLE,
      }),
    ).toThrow(InvalidPromotionDataError);

    expect(() =>
      Promotion.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: 'branch-1',
        name: 'Order with PER_ELIGIBLE_UNIT fails',
        scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
        selectedBranchIds: ['branch-1'],
        startsAt,
        endsAt,
        activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
        targetType: DISCOUNT_TARGET_TYPE.ORDER,
        effectType: DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
        fixedAmountInToman: 50_000,
        applicationBasis: FIXED_DISCOUNT_APPLICATION_BASIS.PER_ELIGIBLE_UNIT,
        stackingMode: STACKING_MODE.EXCLUSIVE,
      }),
    ).toThrow(InvalidPromotionDataError);
  });

  it('supports and validates per-customer and total application limits on AUTOMATIC-only promotions', () => {
    const autoLimited = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Auto with limits',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt,
      endsAt,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
      maxTotalApplications: 5,
      maxApplicationsPerCustomer: 2,
    });

    expect(autoLimited.maxTotalApplications).toBe(5);
    expect(autoLimited.maxApplicationsPerCustomer).toBe(2);
    expect(autoLimited.hasAvailableTotalCapacity()).toBe(true);
    expect(autoLimited.hasAvailableTotalCapacity(4)).toBe(true);
    expect(autoLimited.hasAvailableTotalCapacity(5)).toBe(false);

    expect(() =>
      Promotion.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        name: 'Invalid limit ordering',
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt,
        endsAt,
        activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        targetType: DISCOUNT_TARGET_TYPE.ORDER,
        effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 1000,
        stackingMode: STACKING_MODE.COMBINABLE,
        maxTotalApplications: 1,
        maxApplicationsPerCustomer: 3,
      }),
    ).toThrow(InvalidPromotionDataError);
  });

  it('enforces EXCLUSIVE_IN_GROUP requires non-empty group while COMBINABLE/EXCLUSIVE forbid it', () => {
    expect(() =>
      Promotion.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        name: 'Missing group',
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt,
        endsAt,
        activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        targetType: DISCOUNT_TARGET_TYPE.ORDER,
        effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 1000,
        stackingMode: STACKING_MODE.EXCLUSIVE_IN_GROUP,
      }),
    ).toThrow(InvalidPromotionDataError);

    expect(() =>
      Promotion.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        name: 'Unexpected group',
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt,
        endsAt,
        activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        targetType: DISCOUNT_TARGET_TYPE.ORDER,
        effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        percentageBps: 1000,
        stackingMode: STACKING_MODE.COMBINABLE,
        exclusivityGroup: 'grp-1',
      }),
    ).toThrow(InvalidPromotionDataError);
  });

  it('cleanly clears obsolete fields when switching effectType or stackingMode on update', () => {
    const promo = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Switchable Promo',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt,
      endsAt,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1500,
      stackingMode: STACKING_MODE.EXCLUSIVE_IN_GROUP,
      exclusivityGroup: 'group-a',
    });

    promo.update({
      effectType: DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
      fixedAmountInToman: 50_000,
      applicationBasis: FIXED_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    expect(promo.effect.effectType).toBe(DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT);
    expect(promo.effect.percentageBps).toBeNull();
    expect(promo.effect.fixedAmount?.amountInToman).toBe(50_000);
    expect(promo.stacking.stackingMode).toBe(STACKING_MODE.COMBINABLE);
    expect(promo.stacking.exclusivityGroup).toBeNull();
  });
});
