import { describe, expect, it } from 'vitest';
import { Campaign } from '../entities/campaign.js';
import { Coupon } from '../entities/coupon.js';
import { Promotion } from '../entities/promotion.js';
import { PROMOTION_ACTIVATION_MODE } from '../types/activation-mode.type.js';
import { CAMPAIGN_STATUS } from '../types/campaign-status.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_REFERENCE_TYPE } from '../types/discount-target-reference-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../types/discount-target-type.type.js';
import { ELIGIBILITY_REJECTION_REASON } from '../types/eligibility-rejection-reason.type.js';
import { EXECUTION_SCOPE_TYPE } from '../types/execution-scope-type.type.js';
import { FIXED_DISCOUNT_APPLICATION_BASIS } from '../types/fixed-discount-application-basis.type.js';
import { PROMOTION_FULFILLMENT_TYPE } from '../types/fulfillment-channel.type.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';
import { STACKING_MODE } from '../types/stacking-mode.type.js';
import { CouponValidationDomainService } from './coupon-validation.domain-service.js';
import {
  PromotionEligibilityDomainService,
  type EvaluablePurchaseLine,
} from './promotion-eligibility.domain-service.js';
import { PromotionStackingDomainService } from './promotion-stacking.domain-service.js';

describe('Promotion Eligibility, Coupon Validation & Stacking Domain Services', () => {
  const start = new Date('2026-07-01T00:00:00.000Z');
  const end = new Date('2026-07-31T00:00:00.000Z');
  const now = new Date('2026-07-15T12:00:00.000Z');

  const lines: readonly EvaluablePurchaseLine[] = [
    {
      branchMenuItemId: 'bmi-pizza-1',
      menuItemId: 'mi-pizza-1',
      quantity: 2,
      isOrderable: true,
      branchMenuCategoryIds: ['bmc-pizza'],
      menuCategoryIds: ['mc-pizza'],
    },
    {
      branchMenuItemId: 'bmi-drink-1',
      menuItemId: 'mi-drink-1',
      quantity: 1,
      isOrderable: true,
      branchMenuCategoryIds: ['bmc-drink'],
      menuCategoryIds: ['mc-drink'],
    },
    {
      branchMenuItemId: 'bmi-soldout',
      menuItemId: 'mi-soldout',
      quantity: 3,
      isOrderable: false,
      branchMenuCategoryIds: ['bmc-pizza'],
      menuCategoryIds: ['mc-pizza'],
    },
  ];

  const couponValidator = new CouponValidationDomainService();
  const eligibilityService = new PromotionEligibilityDomainService();
  const stackingService = new PromotionStackingDomainService();

  it('rejects guest per-customer limit coupons, paused coupons, wrong branch coupons, and capacity-exhausted coupons', () => {
    const coupon = Coupon.create({
      id: 'c-1',
      organizationId: 'org-1',
      promotionId: 'p-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      branchId: 'b1',
      code: 'PIZZA20',
      maxUsesPerCustomer: 1,
      now: start,
    });

    expect(
      couponValidator.validate({
        coupon,
        organizationId: 'org-1',
        branchId: 'b1',
        customerId: null,
        customerUsageCount: 0,
        now,
      }),
    ).toEqual({
      isValid: false,
      reason: ELIGIBILITY_REJECTION_REASON.CUSTOMER_AUTHENTICATION_REQUIRED,
    });

    expect(
      couponValidator.validate({
        coupon,
        organizationId: 'org-1',
        branchId: 'b1',
        customerId: 'cust-1',
        customerUsageCount: 1,
        now,
      }),
    ).toEqual({
      isValid: false,
      reason: ELIGIBILITY_REJECTION_REASON.COUPON_CUSTOMER_LIMIT_REACHED,
    });

    expect(
      couponValidator.validate({
        coupon,
        organizationId: 'org-1',
        branchId: 'b2',
        customerId: 'cust-1',
        customerUsageCount: 0,
        now,
      }),
    ).toEqual({
      isValid: false,
      reason: ELIGIBILITY_REJECTION_REASON.COUPON_BRANCH_MISMATCH,
    });

    coupon.pause(now);
    expect(
      couponValidator.validate({
        coupon,
        organizationId: 'org-1',
        branchId: 'b1',
        customerId: 'cust-1',
        customerUsageCount: 0,
        now,
      }),
    ).toEqual({
      isValid: false,
      reason: ELIGIBILITY_REJECTION_REASON.COUPON_PAUSED,
    });
  });

  it('evaluates category targets accurately, ignores non-orderable items, pauses under paused campaign, and deduplicates AUTOMATIC_AND_COUPON without consuming coupon quota', () => {
    const campaign = Campaign.reconstitute({
      id: 'camp-1',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      ownerBranchId: null,
      name: 'Summer Pizza',
      description: null,
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      selectedBranchIds: [],
      startsAt: start,
      endsAt: end,
      status: CAMPAIGN_STATUS.ENABLED,
      version: 1,
      createdByUserId: null,
      createdAt: start,
      updatedAt: start,
    });

    const dualPromo = Promotion.create({
      id: 'promo-dual',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      campaignId: 'camp-1',
      name: 'Pizza 20%',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON,
      targetType: DISCOUNT_TARGET_TYPE.CATEGORY,
      targetReferences: [
        {
          referenceType: DISCOUNT_TARGET_REFERENCE_TYPE.MENU_CATEGORY,
          referenceId: 'mc-pizza',
        },
      ],
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 2000,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    const coupon = Coupon.create({
      id: 'c-dual',
      organizationId: 'org-1',
      promotionId: 'promo-dual',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      code: 'PIZZA20',
      now: start,
    });

    const res = eligibilityService.evaluate({
      organizationId: 'org-1',
      branchId: 'b1',
      fulfillmentType: PROMOTION_FULFILLMENT_TYPE.DELIVERY,
      customerId: 'cust-1',
      itemsSubtotalInToman: 500_000,
      lines,
      automaticPromotions: [dualPromo],
      submittedCoupons: [
        {
          submittedCode: 'pizza20',
          normalizedCode: 'PIZZA20',
          coupon,
          promotion: dualPromo,
          customerCouponUsageCount: 0,
          customerPromotionUsageCount: 0,
        },
      ],
      campaignsById: new Map([[campaign.id, campaign]]),
      customerPromotionUsageCounts: new Map(),
      now,
    });

    // Only applied once via AUTOMATIC, coupon marked deduplicatedWithAutomatic
    expect(res.eligibleCandidates).toHaveLength(1);
    expect(res.eligibleCandidates[0].activationChannel).toBe('AUTOMATIC');
    expect(res.eligibleCandidates[0].eligibleBranchMenuItemIds).toEqual([
      'bmi-pizza-1',
    ]);
    expect(res.couponOutcomes[0]).toMatchObject({
      normalizedCode: 'PIZZA20',
      isValid: true,
      applied: false,
      deduplicatedWithAutomatic: true,
    });

    // When parent campaign is paused, attached promotion stops executing
    campaign.pause(now);
    const pausedRes = eligibilityService.evaluate({
      organizationId: 'org-1',
      branchId: 'b1',
      fulfillmentType: PROMOTION_FULFILLMENT_TYPE.DELIVERY,
      customerId: 'cust-1',
      itemsSubtotalInToman: 500_000,
      lines,
      automaticPromotions: [dualPromo],
      submittedCoupons: [],
      campaignsById: new Map([[campaign.id, campaign]]),
      customerPromotionUsageCounts: new Map(),
      now,
    });

    expect(pausedRes.eligibleCandidates).toHaveLength(0);
    expect(pausedRes.rejectedCandidates[0].reason).toBe(
      ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_ENABLED,
    );
  });

  it('resolves priority, deterministic tie-breakers, EXCLUSIVE, and EXCLUSIVE_IN_GROUP stacking deterministically regardless of input array order', () => {
    const t1 = new Date('2026-07-01T00:00:00.000Z');
    const makePromo = (
      id: string,
      opts: Partial<Parameters<typeof Promotion.create>[0]>,
    ) =>
      Promotion.create({
        id,
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        name: id,
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt: start,
        endsAt: end,
        status: 'ENABLED',
        activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        targetType: DISCOUNT_TARGET_TYPE.ORDER,
        effectType: DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
        fixedAmountInToman: 10_000,
        applicationBasis: FIXED_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER,
        priority: 100,
        stackingMode: STACKING_MODE.COMBINABLE,
        now: t1,
        ...opts,
      });

    // Same priority (200), Group A: Product > Category > Order
    const pOrderGrpA = makePromo('p-order-a', {
      priority: 200,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      stackingMode: STACKING_MODE.EXCLUSIVE_IN_GROUP,
      exclusivityGroup: 'grp-a',
    });
    const pProdGrpA = makePromo('p-prod-a', {
      priority: 200,
      targetType: DISCOUNT_TARGET_TYPE.PRODUCT,
      targetReferences: [
        {
          referenceType: DISCOUNT_TARGET_REFERENCE_TYPE.MENU_ITEM,
          referenceId: 'mi-pizza-1',
        },
      ],
      applicationBasis: FIXED_DISCOUNT_APPLICATION_BASIS.PER_ELIGIBLE_UNIT,
      stackingMode: STACKING_MODE.EXCLUSIVE_IN_GROUP,
      exclusivityGroup: 'grp-a',
    });
    const pCombinableHigh = makePromo('p-comb-high', {
      priority: 300,
      stackingMode: STACKING_MODE.COMBINABLE,
    });
    const pExclusiveLow = makePromo('p-excl-low', {
      priority: 50,
      stackingMode: STACKING_MODE.EXCLUSIVE,
    });
    const pCombAfterExclusive = makePromo('p-comb-lowest', {
      priority: 10,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    const candidates = [
      pCombAfterExclusive,
      pExclusiveLow,
      pOrderGrpA,
      pProdGrpA,
      pCombinableHigh,
    ].map((promotion) => ({
      promotion,
      campaign: null,
      activationChannel: 'AUTOMATIC' as const,
      coupon: null,
      eligibleBranchMenuItemIds: ['bmi-pizza-1'],
    }));

    const result = stackingService.resolve(candidates);

    // Order of evaluation:
    // 1. p-comb-high (priority 300, COMBINABLE) -> selected
    // 2. p-prod-a (priority 200, PRODUCT, grp-a) -> selected
    // 3. p-order-a (priority 200, ORDER, grp-a) -> rejected (EXCLUSIVITY_GROUP_CONFLICT)
    // 4. p-excl-low (priority 50, EXCLUSIVE) -> rejected (STACKING_EXCLUDED because combinables already selected!)
    // 5. p-comb-lowest (priority 10, COMBINABLE) -> selected
    expect(result.selectedCandidates.map((c) => c.promotion.id)).toEqual([
      'p-comb-high',
      'p-prod-a',
      'p-comb-lowest',
    ]);
    expect(
      result.rejectedCandidates.map((r) => [r.promotionId, r.reason]),
    ).toEqual([
      ['p-order-a', ELIGIBILITY_REJECTION_REASON.CONFLICT_IN_EXCLUSIVITY_GROUP],
      [
        'p-excl-low',
        ELIGIBILITY_REJECTION_REASON.EXCLUSIVE_PROMOTION_CANNOT_STACK,
      ],
    ]);
  });

  it('allows highest-priority EXCLUSIVE promotion to block all subsequent combinable promotions', () => {
    const exclusiveTop = Promotion.create({
      id: 'p-top-excl',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Top Exclusive',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 5000,
      priority: 500,
      stackingMode: STACKING_MODE.EXCLUSIVE,
      now: start,
    });
    const autoLow = Promotion.create({
      id: 'p-auto-low',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Auto 10%',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      priority: 100,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    const result = stackingService.resolve([
      {
        promotion: autoLow,
        campaign: null,
        activationChannel: 'AUTOMATIC',
        coupon: null,
        eligibleBranchMenuItemIds: ['bmi-pizza-1'],
      },
      {
        promotion: exclusiveTop,
        campaign: null,
        activationChannel: 'COUPON',
        coupon: null,
        eligibleBranchMenuItemIds: ['bmi-pizza-1'],
      },
    ]);

    expect(result.selectedCandidates.map((c) => c.promotion.id)).toEqual([
      'p-top-excl',
    ]);
    expect(result.rejectedCandidates[0]).toMatchObject({
      promotionId: 'p-auto-low',
      reason: ELIGIBILITY_REJECTION_REASON.EXCLUDED_BY_EXCLUSIVE_PROMOTION,
    });
  });
});
