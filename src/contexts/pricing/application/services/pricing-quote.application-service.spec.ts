import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';
import { InvalidPricingDataError } from '../../domain/errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../../domain/errors/pricing-error-code.js';
import { PricingOfferingMismatchError } from '../../domain/errors/pricing-offering-mismatch.error.js';
import { PricingOfferingNotOrderableError } from '../../domain/errors/pricing-offering-not-orderable.error.js';
import { CHARGE_APPLICABILITY } from '../../domain/types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../../domain/types/charge-type.type.js';
import { FULFILLMENT_TYPE } from '../../domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../domain/types/price-quote-status.type.js';
import { PRICE_SOURCE } from '../../domain/types/price-source.type.js';
import { QUOTE_PURPOSE } from '../../domain/types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../domain/types/tax-calculation-basis.type.js';
import { BranchPricingPolicyNotConfiguredError } from '../errors/branch-pricing-policy-not-configured.error.js';
import { PricingBranchNotFoundError } from '../errors/pricing-branch-not-found.error.js';
import { PricingPromotionCouponRejectedError } from '../errors/pricing-promotion-coupon-rejected.error.js';
import { PricingQuoteCompensationFailedError } from '../errors/pricing-quote-compensation-failed.error.js';
import { PricingQuoteIdempotencyConflictError } from '../errors/pricing-quote-idempotency-conflict.error.js';
import type { BranchPricingPolicyRepository } from '../ports/branch-pricing-policy.repository.port.js';
import {
  DuplicatePriceQuoteIdempotencyError,
  type PriceQuoteRepository,
} from '../ports/price-quote.repository.port.js';
import type {
  PricingMenuOffering,
  PricingMenuReadPort,
} from '../ports/pricing-menu-read.port.js';
import type { PricingPromotionEvaluationPort } from '../ports/pricing-promotion-evaluation.port.js';
import type { PricingUsageCompensationRepository } from '../ports/pricing-usage-compensation.repository.port.js';
import { PricingQuoteApplicationService } from './pricing-quote.application-service.js';

function createMenuOffering(
  overrides: Partial<PricingMenuOffering> = {},
): PricingMenuOffering {
  return {
    branchMenuItemId: 'bmi-1',
    menuItemId: 'mi-1',
    organizationId: 'org-1',
    branchId: 'branch-1',
    isOrderable: true,
    unavailableReason: null,
    basePriceInToman: 300_000,
    priceOverrideInToman: null,
    ...overrides,
  };
}

describe('PricingQuoteApplicationService', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  const clock: Clock = { now: () => now };
  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  function createSut() {
    const menuReadPort: PricingMenuReadPort = {
      findOfferingsByIds: vi.fn().mockResolvedValue(new Map()),
      findBranchSummary: vi.fn().mockResolvedValue({
        branchId: 'branch-1',
        organizationId: 'org-1',
        isOrganizationActive: true,
        isBranchActive: true,
      }),
    };

    const policyRepository: BranchPricingPolicyRepository = {
      findByBranchId: vi.fn().mockResolvedValue(null),
      findByOrganizationAndBranchId: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
    };

    const quoteRepository: PriceQuoteRepository = {
      findById: vi.fn(),
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockResolvedValue(undefined),
    };

    const promotionPort: PricingPromotionEvaluationPort = {
      evaluatePromotions: vi.fn().mockResolvedValue({
        evaluatedAt: now,
        instructions: [],
        couponOutcomes: [],
      }),
      reserveUsages: vi.fn().mockResolvedValue(undefined),
      releaseUsages: vi.fn().mockResolvedValue(undefined),
      sanitizePublicCouponRejectionReason: vi.fn((reason) => {
        if (!reason) return null;
        if (
          reason === 'COUPON_NOT_FOUND' ||
          reason === 'COUPON_PAUSED' ||
          reason === 'PROMOTION_BRANCH_MISMATCH'
        ) {
          return 'COUPON_NOT_APPLICABLE';
        }
        return reason;
      }),
    };

    const compensationRepository: PricingUsageCompensationRepository = {
      recordFailure: vi.fn().mockResolvedValue({
        id: 'comp-1',
        organizationId: 'org-1',
        quoteId: 'q-1',
        reservationKey: 'price-quote:q-1',
        reason: 'PRICE_QUOTE_SAVE_FAILED',
        originalErrorCode: null,
        lastErrorMessage: 'release boom',
        status: 'PENDING',
        attempts: 1,
        nextRetryAt: now,
        resolvedAt: null,
        createdAt: now,
        updatedAt: now,
      }),
      findDuePending: vi.fn().mockResolvedValue([]),
      markResolved: vi.fn().mockResolvedValue(undefined),
      markAttemptFailed: vi.fn().mockResolvedValue(undefined),
    };

    const service = new PricingQuoteApplicationService(
      menuReadPort,
      policyRepository,
      quoteRepository,
      promotionPort,
      compensationRepository,
      clock,
      logger,
    );

    return {
      service,
      menuReadPort,
      policyRepository,
      quoteRepository,
      promotionPort,
      compensationRepository,
    };
  }

  it('returns an authoritative zero-state quote for empty cart', () => {
    const { service } = createSut();
    const quote = service.createEmptyQuote();

    expect(quote.branchId).toBeNull();
    expect(quote.lines).toEqual([]);
    expect(quote.breakdown.itemsSubtotalInToman).toBe(0);
    expect(quote.breakdown.finalTotalInToman).toBe(0);
    expect(quote.status).toBe(PRICE_QUOTE_STATUS.CALCULATED);
  });

  it('calculates cart quotes without persisting and applies branch policy', async () => {
    const { service, menuReadPort, policyRepository, quoteRepository } =
      createSut();

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        [
          'bmi-1',
          createMenuOffering({
            branchMenuItemId: 'bmi-1',
            basePriceInToman: 200_000,
            priceOverrideInToman: 250_000,
          }),
        ],
        [
          'bmi-2',
          createMenuOffering({
            branchMenuItemId: 'bmi-2',
            isOrderable: false,
            unavailableReason: 'ITEM_UNAVAILABLE',
            basePriceInToman: 100_000,
          }),
        ],
      ]),
    );

    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 900,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [
          {
            code: 'PACKAGING',
            type: CHARGE_TYPE.PACKAGING,
            label: 'Packaging',
            amountInToman: 10_000,
            applicability: CHARGE_APPLICABILITY.ALWAYS,
            taxable: false,
            isEnabled: true,
          },
        ],
        now,
      }),
    );

    const quote = await service.calculateCartQuote({
      branchId: 'branch-1',
      cartId: 'cart-1',
      items: [
        { branchMenuItemId: 'bmi-1', quantity: 2 },
        { branchMenuItemId: 'bmi-2', quantity: 1 },
      ],
    });

    expect(quoteRepository.save).not.toHaveBeenCalled();
    expect(quote.lines[0].effectiveUnitPriceInToman).toBe(250_000);
    expect(quote.lines[0].priceSource).toBe(PRICE_SOURCE.BRANCH_OVERRIDE);
    expect(quote.lines[0].lineTotalInToman).toBe(500_000);
    expect(quote.lines[1].includedInSubtotal).toBe(false);
    expect(quote.breakdown.itemsSubtotalInToman).toBe(500_000);
    expect(quote.breakdown.chargesTotalInToman).toBe(10_000);
    expect(quote.breakdown.tax.taxAmountInToman).toBe(45_000);
    expect(quote.breakdown.finalTotalInToman).toBe(555_000);
  });

  it('throws PricingBranchNotFoundError on previewQuote when branch does not exist', async () => {
    const { service, menuReadPort } = createSut();
    vi.mocked(menuReadPort.findBranchSummary).mockResolvedValue(null);

    await expect(
      service.previewQuote({
        branchId: 'missing-branch',
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(PricingBranchNotFoundError);
  });

  it('issues and persists an immutable quote on issueOrderQuote and rejects unavailable or unconfigured branches', async () => {
    const { service, menuReadPort, policyRepository, quoteRepository } =
      createSut();

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-1' })]]),
    );

    await expect(
      service.issueOrderQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        fulfillmentType: FULFILLMENT_TYPE.PICKUP,
        items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
      }),
    ).rejects.toThrow(BranchPricingPolicyNotConfiguredError);

    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );

    const issued = await service.issueOrderQuote({
      branchId: 'branch-1',
      requestedByUserId: 'user-1',
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
    });

    expect(issued.status).toBe(PRICE_QUOTE_STATUS.ISSUED);
    expect(issued.isPolicyConfigured).toBe(true);
    expect(issued.breakdown.finalTotalInToman).toBe(600_000);
    expect(quoteRepository.save).toHaveBeenCalledTimes(1);

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        [
          'bmi-1',
          createMenuOffering({
            branchMenuItemId: 'bmi-1',
            isOrderable: false,
            unavailableReason: 'ITEM_UNAVAILABLE',
          }),
        ],
      ]),
    );

    await expect(
      service.issueOrderQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(PricingOfferingNotOrderableError);
  });

  it('rejects ORDER_CHECKOUT purpose on previewQuote and surfaces isPolicyConfigured on unconfigured previews', async () => {
    const { service, menuReadPort } = createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-1' })]]),
    );

    await expect(
      service.previewQuote({
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(InvalidPricingDataError);

    const preview = await service.previewQuote({
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
    });
    expect(preview.status).toBe(PRICE_QUOTE_STATUS.CALCULATED);
    expect(preview.isPolicyConfigured).toBe(false);
    expect(preview.breakdown.finalTotalInToman).toBe(300_000);
  });

  it('rejects HTTP-style issueQuote on unconfigured branch and blocks explicit charge override attempts via internal issueOrderQuote', async () => {
    const { service, menuReadPort, policyRepository, quoteRepository } =
      createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-1' })]]),
    );

    await expect(
      service.issueQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(BranchPricingPolicyNotConfiguredError);
    expect(quoteRepository.save).not.toHaveBeenCalled();

    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 900,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [
          {
            code: 'DELIVERY',
            type: CHARGE_TYPE.DELIVERY,
            label: 'Delivery',
            amountInToman: 40_000,
            applicability: CHARGE_APPLICABILITY.DELIVERY_ONLY,
            taxable: false,
            isEnabled: true,
          },
        ],
        now,
      }),
    );

    let err: unknown;
    try {
      await service.issueOrderQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
        explicitCharges: [
          {
            code: 'DELIVERY',
            type: CHARGE_TYPE.DELIVERY,
            label: 'Free Delivery',
            amountInToman: 0,
            taxable: false,
          },
        ],
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      });
    } catch (error) {
      err = error;
    }

    expect(err).toBeInstanceOf(InvalidPricingDataError);
    expect((err as InvalidPricingDataError).code).toBe(
      PRICING_ERROR_CODE.CHARGE_OVERRIDE_FORBIDDEN,
    );
    expect(quoteRepository.save).not.toHaveBeenCalled();
  });

  it('propagates PricingOfferingMismatchError when Menu adapter returns a mismatched offering ID', async () => {
    const { service, menuReadPort } = createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        ['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-other' })],
      ]),
    );

    await expect(
      service.previewQuote({
        branchId: 'branch-1',
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(PricingOfferingMismatchError);
  });

  it('evaluates promotions on previewQuote without reserving coupon quota and surfaces rejected coupon outcomes', async () => {
    const { service, menuReadPort, promotionPort } = createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-1' })]]),
    );
    vi.mocked(promotionPort.evaluatePromotions).mockResolvedValue({
      evaluatedAt: now,
      instructions: [],
      couponOutcomes: [
        {
          submittedCode: 'expired20',
          normalizedCode: 'EXPIRED20',
          couponId: 'coupon-1',
          promotionId: 'promo-1',
          isValid: false,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason: 'COUPON_EXPIRED',
        },
      ],
    });

    const quote = await service.previewQuote({
      branchId: 'branch-1',
      couponCodes: ['expired20'],
      items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
    });

    expect(quote.couponOutcomes[0].rejectionReason).toBe('COUPON_EXPIRED');
    expect(promotionPort.reserveUsages).not.toHaveBeenCalled();
  });

  it('rejects unapplied coupon codes on authoritative issueOrderQuote', async () => {
    const { service, menuReadPort, policyRepository, promotionPort, quoteRepository } =
      createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-1' })]]),
    );
    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );
    vi.mocked(promotionPort.evaluatePromotions).mockResolvedValue({
      evaluatedAt: now,
      instructions: [],
      couponOutcomes: [
        {
          submittedCode: 'BAD',
          normalizedCode: 'BAD',
          couponId: null,
          promotionId: null,
          isValid: false,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason: 'COUPON_NOT_FOUND',
        },
      ],
    });

    await expect(
      service.issueOrderQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        couponCodes: ['BAD'],
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(PricingPromotionCouponRejectedError);
    expect(promotionPort.reserveUsages).not.toHaveBeenCalled();
    expect(quoteRepository.save).not.toHaveBeenCalled();
  });

  it('reserves applied coupons on issueOrderQuote and releases reservations if quote persistence fails', async () => {
    const { service, menuReadPort, policyRepository, promotionPort, quoteRepository } =
      createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        [
          'bmi-1',
          createMenuOffering({
            branchMenuItemId: 'bmi-1',
            basePriceInToman: 200_000,
          }),
        ],
      ]),
    );
    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );
    vi.mocked(promotionPort.evaluatePromotions).mockResolvedValue({
      evaluatedAt: now,
      instructions: [
        {
          promotionId: 'promo-1',
          promotionName: 'SAVE20',
          promotionVersion: 1,
          campaignId: null,
          campaignName: null,
          activationSource: 'COUPON',
          couponId: 'coupon-1',
          couponCode: 'SAVE20',
          targetType: 'ORDER',
          eligibleBranchMenuItemIds: ['bmi-1'],
          effectType: 'PERCENTAGE',
          percentageBps: 2000,
          fixedAmountInToman: null,
          applicationBasis: null,
          maxDiscountAmountInToman: null,
          priority: 100,
          stackingMode: 'COMBINABLE',
          exclusivityGroup: null,
        },
      ],
      couponOutcomes: [
        {
          submittedCode: 'SAVE20',
          normalizedCode: 'SAVE20',
          couponId: 'coupon-1',
          promotionId: 'promo-1',
          isValid: true,
          applied: true,
          deduplicatedWithAutomatic: false,
          rejectionReason: null,
        },
      ],
    });

    vi.mocked(quoteRepository.save).mockRejectedValueOnce(new Error('DB write error'));

    await expect(
      service.issueOrderQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        couponCodes: ['SAVE20'],
        usageReservation: {
          reservationKey: 'ord-99',
          referenceType: 'ORDER',
        },
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow('DB write error');

    expect(promotionPort.reserveUsages).toHaveBeenCalledTimes(1);
    expect(promotionPort.releaseUsages).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        reservationKey: 'ord-99',
        reason: 'PRICE_QUOTE_SAVE_FAILED',
      }),
    );
  });

  it('automatically creates server-controlled reservation for HTTP issueQuote even without explicit usageReservation across AUTOMATIC and COUPON promos', async () => {
    const {
      service,
      menuReadPort,
      policyRepository,
      promotionPort,
      quoteRepository,
    } = createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        [
          'bmi-1',
          createMenuOffering({
            branchMenuItemId: 'bmi-1',
            basePriceInToman: 200_000,
          }),
        ],
      ]),
    );
    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );
    vi.mocked(promotionPort.evaluatePromotions).mockResolvedValue({
      evaluatedAt: now,
      instructions: [
        {
          promotionId: 'promo-auto-1',
          promotionName: 'Auto 10%',
          promotionVersion: 1,
          campaignId: null,
          campaignName: null,
          activationSource: 'AUTOMATIC',
          couponId: null,
          couponCode: null,
          targetType: 'ORDER',
          eligibleBranchMenuItemIds: ['bmi-1'],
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
      couponOutcomes: [
        {
          submittedCode: 'AUTO_DUP',
          normalizedCode: 'AUTO_DUP',
          couponId: 'c-dup',
          promotionId: 'promo-auto-1',
          isValid: true,
          applied: false,
          deduplicatedWithAutomatic: true,
          rejectionReason: null,
        },
      ],
    });

    const issued = await service.issueQuote({
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      requestedByUserId: 'user-1',
      couponCodes: ['AUTO_DUP'],
      items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
    });

    expect(issued.usageReservationKey).toBe(`price-quote:${issued.quoteId}`);
    expect(promotionPort.reserveUsages).toHaveBeenCalledWith(
      expect.objectContaining({
        reservationKey: `price-quote:${issued.quoteId}`,
        referenceType: 'PRICE_QUOTE',
        referenceId: issued.quoteId,
        applications: [
          expect.objectContaining({
            promotionId: 'promo-auto-1',
            activationChannel: 'AUTOMATIC',
            couponCode: null,
            discountAmountInToman: 20_000,
          }),
        ],
      }),
    );
    expect(quoteRepository.save).toHaveBeenCalledTimes(1);
  });

  it('persists compensation record and throws PricingQuoteCompensationFailedError when both save and synchronous release fail', async () => {
    const {
      service,
      menuReadPort,
      policyRepository,
      promotionPort,
      quoteRepository,
      compensationRepository,
    } = createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering()]]),
    );
    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );
    vi.mocked(promotionPort.evaluatePromotions).mockResolvedValue({
      evaluatedAt: now,
      instructions: [
        {
          promotionId: 'promo-1',
          promotionName: 'SAVE20',
          promotionVersion: 1,
          campaignId: null,
          campaignName: null,
          activationSource: 'COUPON',
          couponId: 'coupon-1',
          couponCode: 'SAVE20',
          targetType: 'ORDER',
          eligibleBranchMenuItemIds: ['bmi-1'],
          effectType: 'PERCENTAGE',
          percentageBps: 2000,
          fixedAmountInToman: null,
          applicationBasis: null,
          maxDiscountAmountInToman: null,
          priority: 100,
          stackingMode: 'COMBINABLE',
          exclusivityGroup: null,
        },
      ],
      couponOutcomes: [
        {
          submittedCode: 'SAVE20',
          normalizedCode: 'SAVE20',
          couponId: 'coupon-1',
          promotionId: 'promo-1',
          isValid: true,
          applied: true,
          deduplicatedWithAutomatic: false,
          rejectionReason: null,
        },
      ],
    });

    vi.mocked(quoteRepository.save).mockRejectedValueOnce(new Error('DB down'));
    vi.mocked(promotionPort.releaseUsages).mockRejectedValueOnce(
      new Error('Promotion TX failed'),
    );

    await expect(
      service.issueOrderQuote({
        branchId: 'branch-1',
        requestedByUserId: 'user-1',
        couponCodes: ['SAVE20'],
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(PricingQuoteCompensationFailedError);

    expect(compensationRepository.recordFailure).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('replays identical idempotencyKey without duplicate reservations and rejects payload mismatches', async () => {
    const {
      service,
      menuReadPort,
      policyRepository,
      promotionPort,
      quoteRepository,
    } = createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering()]]),
    );
    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );

    let storedQuote: import('../../domain/entities/price-quote.entity.js').PriceQuote | null =
      null;
    vi.mocked(quoteRepository.save).mockImplementation(async (q) => {
      storedQuote = q;
    });
    vi.mocked(quoteRepository.findByIdempotencyKey).mockImplementation(
      async (_u, k) =>
        storedQuote && storedQuote.idempotencyKey === k ? storedQuote : null,
    );

    const first = await service.issueQuote({
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      requestedByUserId: 'user-1',
      idempotencyKey: 'idem-abc-1',
      items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
    });

    const replay = await service.issueQuote({
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      requestedByUserId: 'user-1',
      idempotencyKey: 'idem-abc-1',
      items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
    });

    expect(replay.quoteId).toBe(first.quoteId);
    expect(quoteRepository.save).toHaveBeenCalledTimes(1);

    await expect(
      service.issueQuote({
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
        requestedByUserId: 'user-1',
        idempotencyKey: 'idem-abc-1',
        items: [{ branchMenuItemId: 'bmi-1', quantity: 3 }],
      }),
    ).rejects.toThrow(PricingQuoteIdempotencyConflictError);

    // Concurrent race producing DuplicatePriceQuoteIdempotencyError releases loser & returns winner
    vi.mocked(quoteRepository.findByIdempotencyKey)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(storedQuote);
    vi.mocked(promotionPort.evaluatePromotions).mockResolvedValueOnce({
      evaluatedAt: now,
      instructions: [
        {
          promotionId: 'promo-1',
          promotionName: 'Auto 10%',
          promotionVersion: 1,
          campaignId: null,
          campaignName: null,
          activationSource: 'AUTOMATIC',
          couponId: null,
          couponCode: null,
          targetType: 'ORDER',
          eligibleBranchMenuItemIds: ['bmi-1'],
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
      couponOutcomes: [],
    });
    vi.mocked(quoteRepository.save).mockRejectedValueOnce(
      new DuplicatePriceQuoteIdempotencyError('user-1', 'idem-abc-1'),
    );

    const racedWinner = await service.issueQuote({
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      requestedByUserId: 'user-1',
      idempotencyKey: 'idem-abc-1',
      items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
    });
    expect(racedWinner.quoteId).toBe(first.quoteId);
    expect(promotionPort.releaseUsages).toHaveBeenCalledTimes(1);
  });

  it('forbids promotions and coupons on MANUAL_QUOTE issuance and never claims unused reservation keys', async () => {
    const { service, menuReadPort, policyRepository, promotionPort } =
      createSut();
    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering()]]),
    );
    vi.mocked(policyRepository.findByBranchId).mockResolvedValue(
      BranchPricingPolicy.create({
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 0,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [],
        now,
      }),
    );

    await expect(
      service.issueQuote({
        branchId: 'branch-1',
        purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
        requestedByUserId: 'staff-1',
        couponCodes: ['SAVE20'],
        items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
      }),
    ).rejects.toThrow(InvalidPricingDataError);

    const manualQuote = await service.issueQuote({
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.MANUAL_QUOTE,
      requestedByUserId: 'staff-1',
      usageReservation: {
        reservationKey: 'should-not-stick',
        referenceType: 'MANUAL',
      },
      items: [{ branchMenuItemId: 'bmi-1', quantity: 1 }],
    });

    expect(manualQuote.usageReservationKey).toBeNull();
    expect(promotionPort.evaluatePromotions).not.toHaveBeenCalled();
    expect(promotionPort.reserveUsages).not.toHaveBeenCalled();
  });
});
