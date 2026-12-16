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
import type { BranchPricingPolicyRepository } from '../ports/branch-pricing-policy.repository.port.js';
import type { PriceQuoteRepository } from '../ports/price-quote.repository.port.js';
import type {
  PricingMenuOffering,
  PricingMenuReadPort,
} from '../ports/pricing-menu-read.port.js';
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
      save: vi.fn().mockResolvedValue(undefined),
    };

    const service = new PricingQuoteApplicationService(
      menuReadPort,
      policyRepository,
      quoteRepository,
      clock,
      logger,
    );

    return { service, menuReadPort, policyRepository, quoteRepository };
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
});
