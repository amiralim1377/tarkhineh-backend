import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';
import { PricingOfferingNotOrderableError } from '../../domain/errors/pricing-offering-not-orderable.error.js';
import { CHARGE_APPLICABILITY } from '../../domain/types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../../domain/types/charge-type.type.js';
import { FULFILLMENT_TYPE } from '../../domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../domain/types/price-quote-status.type.js';
import { PRICE_SOURCE } from '../../domain/types/price-source.type.js';
import { ROUNDING_MODE } from '../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../domain/types/tax-calculation-basis.type.js';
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
    isOrganizationActive: true,
    isBranchActive: true,
    isBranchMenuItemActive: true,
    isMenuItemActive: true,
    isAvailable: true,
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
            isAvailable: false,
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

  it('issues and persists an immutable quote on issueOrderQuote and rejects unavailable items', async () => {
    const { service, menuReadPort, quoteRepository } = createSut();

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([['bmi-1', createMenuOffering({ branchMenuItemId: 'bmi-1' })]]),
    );

    const issued = await service.issueOrderQuote({
      branchId: 'branch-1',
      requestedByUserId: 'user-1',
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      items: [{ branchMenuItemId: 'bmi-1', quantity: 2 }],
    });

    expect(issued.status).toBe(PRICE_QUOTE_STATUS.ISSUED);
    expect(issued.breakdown.finalTotalInToman).toBe(600_000);
    expect(quoteRepository.save).toHaveBeenCalledTimes(1);

    vi.mocked(menuReadPort.findOfferingsByIds).mockResolvedValue(
      new Map([
        [
          'bmi-1',
          createMenuOffering({
            branchMenuItemId: 'bmi-1',
            isAvailable: false,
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
});
