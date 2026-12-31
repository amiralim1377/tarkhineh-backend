import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import { Coupon } from '../../domain/entities/coupon.js';
import { Promotion } from '../../domain/entities/promotion.js';
import { PROMOTION_ACTIVATION_MODE } from '../../domain/types/activation-mode.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../../domain/types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../../domain/types/discount-target-type.type.js';
import { ELIGIBILITY_REJECTION_REASON } from '../../domain/types/eligibility-rejection-reason.type.js';
import { EXECUTION_SCOPE_TYPE } from '../../domain/types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../../domain/types/owner-type.type.js';
import { PROMOTION_STATUS } from '../../domain/types/promotion-status.type.js';
import { STACKING_MODE } from '../../domain/types/stacking-mode.type.js';
import { CouponValidationFailedError } from '../errors/coupon-validation-failed.error.js';
import type { CampaignRepository } from '../ports/campaign.repository.port.js';
import type { CouponUsageRepository } from '../ports/coupon-usage.repository.port.js';
import type { CouponRepository } from '../ports/coupon.repository.port.js';
import type { PromotionMenuReadPort } from '../ports/promotion-menu-read.port.js';
import type { PromotionRepository } from '../ports/promotion.repository.port.js';
import { CouponUsageApplicationService } from './coupon-usage.application-service.js';
import { PromotionEvaluationApplicationService } from './promotion-evaluation.application-service.js';

describe('PromotionEvaluationApplicationService & CouponUsageApplicationService', () => {
  const now = new Date('2026-07-10T12:00:00.000Z');
  const start = new Date('2026-07-01T00:00:00.000Z');
  const end = new Date('2026-07-31T00:00:00.000Z');
  const clock: Clock = { now: () => now };
  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  function createDeps() {
    const campaignRepo: CampaignRepository = {
      save: vi.fn(),
      update: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
      findByIds: vi.fn().mockResolvedValue(new Map()),
      findPage: vi.fn(),
    };
    const promotionRepo: PromotionRepository = {
      save: vi.fn(),
      update: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
      findByIds: vi.fn().mockResolvedValue(new Map()),
      findAttachedToCampaign: vi.fn().mockResolvedValue([]),
      findActiveAutomaticCandidatesForBranch: vi.fn().mockResolvedValue([]),
      findPage: vi.fn(),
    };
    const couponRepo: CouponRepository = {
      save: vi.fn(),
      update: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
      findByPromotionId: vi.fn().mockResolvedValue([]),
      findMatchingCodesForBranch: vi.fn().mockResolvedValue([]),
      findPage: vi.fn(),
    };
    const couponUsageRepo: CouponUsageRepository = {
      countActiveTotalUsageForCoupons: vi.fn().mockResolvedValue(new Map()),
      countActiveCustomerUsageForCoupons: vi.fn().mockResolvedValue(new Map()),
      countActiveTotalUsageForPromotions: vi.fn().mockResolvedValue(new Map()),
      countActiveCustomerUsageForPromotions: vi
        .fn()
        .mockResolvedValue(new Map()),
      reserveUsagesAtomically: vi.fn().mockResolvedValue({
        promotionUsages: [],
        couponUsages: [],
      }),
      reserveCouponsAtomically: vi.fn().mockResolvedValue([]),
      confirmRedemptionsAtomically: vi.fn().mockResolvedValue([]),
      confirmAllRedemptionsAtomically: vi.fn().mockResolvedValue({
        promotionUsages: [],
        couponUsages: [],
      }),
      releaseReservationsAtomically: vi.fn().mockResolvedValue([]),
      releaseAllReservationsAtomically: vi.fn().mockResolvedValue({
        promotionUsages: [],
        couponUsages: [],
      }),
      expireStaleReservations: vi.fn().mockResolvedValue(0),
      findSummaryByCouponId: vi.fn(),
      findSummaryByPromotionId: vi.fn(),
      findRecordsPageByCouponId: vi.fn(),
    };
    const menuReadPort: PromotionMenuReadPort = {
      findBranchMenuItemCategories: vi.fn().mockResolvedValue(
        new Map([
          [
            'bmi-1',
            {
              branchMenuItemId: 'bmi-1',
              menuItemId: 'mi-1',
              organizationId: 'org-1',
              branchId: 'branch-1',
              branchMenuCategoryIds: ['bmc-1'],
              menuCategoryIds: ['mc-1'],
            },
          ],
        ]),
      ),
      findMenuItemsByIds: vi.fn().mockResolvedValue(new Map()),
      findBranchMenuItemsByIds: vi.fn().mockResolvedValue(new Map()),
      findMenuCategoriesByIds: vi.fn().mockResolvedValue(new Map()),
      findBranchMenuCategoriesByIds: vi.fn().mockResolvedValue(new Map()),
    };

    return {
      campaignRepo,
      promotionRepo,
      couponRepo,
      couponUsageRepo,
      menuReadPort,
    };
  }

  it('evaluates promotions without ever mutating coupon reservation quota and handles category + coupon stacking', async () => {
    const deps = createDeps();

    const promoAuto = Promotion.create({
      id: 'p-auto',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Auto Order 10%',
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

    const promoCoupon = Promotion.create({
      id: 'p-coupon',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Coupon Pizza 20%',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.CATEGORY,
      targetReferences: [
        { referenceType: 'MENU_CATEGORY', referenceId: 'mc-1' },
      ],
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 2000,
      priority: 200,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    const coupon = Coupon.create({
      id: 'c-1',
      organizationId: 'org-1',
      promotionId: 'p-coupon',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      code: 'PIZZA20',
      now: start,
    });

    vi.mocked(
      deps.promotionRepo.findActiveAutomaticCandidatesForBranch,
    ).mockResolvedValue([promoAuto]);
    vi.mocked(deps.couponRepo.findMatchingCodesForBranch).mockResolvedValue([
      coupon,
    ]);
    vi.mocked(deps.promotionRepo.findByIds).mockResolvedValue(
      new Map([['p-coupon', promoCoupon]]),
    );

    const evalService = new PromotionEvaluationApplicationService(
      deps.promotionRepo,
      deps.campaignRepo,
      deps.couponRepo,
      deps.couponUsageRepo,
      deps.menuReadPort,
      clock,
    );

    const result = await evalService.evaluatePromotions({
      organizationId: 'org-1',
      branchId: 'branch-1',
      fulfillmentType: 'DELIVERY',
      customerId: 'cust-1',
      itemsSubtotalInToman: 500_000,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          quantity: 2,
          isOrderable: true,
        },
      ],
      couponCodes: ['  pizza20  '],
    });

    expect(result.instructions.map((i) => i.promotionId)).toEqual([
      'p-coupon',
      'p-auto',
    ]);
    expect(result.instructions[0].promotionVersion).toBe(1);
    expect(
      deps.couponUsageRepo.reserveCouponsAtomically,
    ).not.toHaveBeenCalled();
  });

  it('rejects duplicate coupons mapping to the same promotion in reserveCouponUsages', async () => {
    const deps = createDeps();
    const promo = Promotion.create({
      id: 'p-1',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Single Promo',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      status: 'ENABLED',
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });
    const c1 = Coupon.create({
      id: 'c-1',
      organizationId: 'org-1',
      promotionId: 'p-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      code: 'CODEA',
      now: start,
    });
    const c2 = Coupon.create({
      id: 'c-2',
      organizationId: 'org-1',
      promotionId: 'p-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      code: 'CODEB',
      now: start,
    });

    vi.mocked(deps.couponRepo.findMatchingCodesForBranch).mockResolvedValue([
      c1,
      c2,
    ]);
    vi.mocked(deps.promotionRepo.findById).mockResolvedValue(promo);

    const usageService = new CouponUsageApplicationService(
      deps.couponRepo,
      deps.promotionRepo,
      deps.campaignRepo,
      deps.couponUsageRepo,
      clock,
      logger,
    );

    try {
      await usageService.reserveCouponUsages({
        organizationId: 'org-1',
        branchId: 'branch-1',
        customerId: 'cust-1',
        couponCodes: ['CODEA', 'CODEB'],
        reservationKey: 'ord-1',
        referenceType: 'ORDER',
      });
      expect.fail('Expected duplicate coupon for same promotion failure');
    } catch (error) {
      expect(error).toBeInstanceOf(CouponValidationFailedError);
      expect((error as CouponValidationFailedError).params?.reason).toBe(
        ELIGIBILITY_REJECTION_REASON.DUPLICATE_COUPON_FOR_PROMOTION,
      );
    }
    expect(
      deps.couponUsageRepo.reserveCouponsAtomically,
    ).not.toHaveBeenCalled();
  });

  it('uses authoritative active ledger counts rather than stale reservedCount during evaluation', async () => {
    const deps = createDeps();
    const limitedAutoPromo = Promotion.reconstitute({
      id: 'p-limited-auto',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      ownerBranchId: null,
      campaignId: null,
      name: 'Limited Auto',
      description: null,
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      selectedBranchIds: [],
      startsAt: start,
      endsAt: end,
      status: PROMOTION_STATUS.ENABLED,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      targetReferences: [],
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1500,
      fixedAmountInToman: null,
      applicationBasis: null,
      maxDiscountAmountInToman: null,
      minOrderSubtotalInToman: null,
      minEligibleQuantity: null,
      allowedFulfillmentTypes: null,
      priority: 100,
      stackingMode: STACKING_MODE.COMBINABLE,
      exclusivityGroup: null,
      maxTotalApplications: 1,
      maxApplicationsPerCustomer: null,
      reservedCount: 1, // stale cached counter still 1 before cleanup runs
      redeemedCount: 0,
      version: 1,
      createdByUserId: null,
      createdAt: start,
      updatedAt: start,
    });

    vi.mocked(
      deps.promotionRepo.findActiveAutomaticCandidatesForBranch,
    ).mockResolvedValue([limitedAutoPromo]);
    // Ledger reports 0 active non-expired rows
    vi.mocked(
      deps.couponUsageRepo.countActiveTotalUsageForPromotions,
    ).mockResolvedValue(new Map([['p-limited-auto', 0]]));

    const evalService = new PromotionEvaluationApplicationService(
      deps.promotionRepo,
      deps.campaignRepo,
      deps.couponRepo,
      deps.couponUsageRepo,
      deps.menuReadPort,
      clock,
    );

    const availableResult = await evalService.evaluatePromotions({
      organizationId: 'org-1',
      branchId: 'branch-1',
      fulfillmentType: 'DELIVERY',
      customerId: 'cust-1',
      itemsSubtotalInToman: 500_000,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          quantity: 1,
          isOrderable: true,
        },
      ],
    });
    expect(availableResult.instructions.map((i) => i.promotionId)).toEqual([
      'p-limited-auto',
    ]);

    // When ledger reports 1 active usage, promotion is rejected
    vi.mocked(
      deps.couponUsageRepo.countActiveTotalUsageForPromotions,
    ).mockResolvedValue(new Map([['p-limited-auto', 1]]));

    const exhaustedResult = await evalService.evaluatePromotions({
      organizationId: 'org-1',
      branchId: 'branch-1',
      fulfillmentType: 'DELIVERY',
      customerId: 'cust-1',
      itemsSubtotalInToman: 500_000,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          quantity: 1,
          isOrderable: true,
        },
      ],
    });
    expect(exhaustedResult.instructions).toEqual([]);
  });

  it('delegates mixed AUTOMATIC + COUPON reservations atomically through reservePromotionUsages', async () => {
    const deps = createDeps();
    const usageService = new CouponUsageApplicationService(
      deps.couponRepo,
      deps.promotionRepo,
      deps.campaignRepo,
      deps.couponUsageRepo,
      clock,
      logger,
    );

    await usageService.reservePromotionUsages({
      organizationId: 'org-1',
      branchId: 'branch-1',
      customerId: 'cust-1',
      reservationKey: 'price-quote:q-mix',
      referenceType: 'PRICE_QUOTE',
      referenceId: 'q-mix',
      applications: [
        {
          promotionId: 'p-auto',
          activationChannel: 'AUTOMATIC',
          couponCode: null,
          discountAmountInToman: 10_000,
        },
        {
          promotionId: 'p-coupon',
          activationChannel: 'COUPON',
          couponCode: ' save10 ',
          discountAmountInToman: 20_000,
        },
      ],
    });

    expect(deps.couponUsageRepo.reserveUsagesAtomically).toHaveBeenCalledTimes(
      1,
    );
    const reserveArg = vi.mocked(deps.couponUsageRepo.reserveUsagesAtomically)
      .mock.calls[0][0];
    expect(reserveArg.applications).toEqual([
      expect.objectContaining({
        promotionId: 'p-auto',
        activationChannel: 'AUTOMATIC',
        normalizedCouponCode: null,
        discountAmountInToman: 10_000,
      }),
      expect.objectContaining({
        promotionId: 'p-coupon',
        activationChannel: 'COUPON',
        normalizedCouponCode: 'SAVE10',
        discountAmountInToman: 20_000,
      }),
    ]);
  });
});
