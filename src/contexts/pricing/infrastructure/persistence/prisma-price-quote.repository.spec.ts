import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';
import { PricingCalculationDomainService } from '../../domain/services/pricing-calculation.domain-service.js';
import { FULFILLMENT_TYPE } from '../../domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../domain/types/price-quote-status.type.js';
import { QUOTE_PURPOSE } from '../../domain/types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../domain/types/tax-calculation-basis.type.js';
import { PrismaPriceQuoteRepository } from './prisma-price-quote.repository.js';

describe('PrismaPriceQuoteRepository', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  let prisma: {
    $transaction: ReturnType<typeof vi.fn>;
    priceQuote: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    priceQuoteAppliedPromotion: {
      create: ReturnType<typeof vi.fn>;
    };
  };
  let repository: PrismaPriceQuoteRepository;

  beforeEach(() => {
    const priceQuoteClient = {
      findUnique: vi.fn(),
      create: vi.fn().mockResolvedValue(undefined),
    };
    const appliedPromoClient = {
      create: vi.fn().mockResolvedValue(undefined),
    };
    prisma = {
      $transaction: vi.fn(async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          priceQuote: priceQuoteClient,
          priceQuoteAppliedPromotion: appliedPromoClient,
        }),
      ),
      priceQuote: priceQuoteClient,
      priceQuoteAppliedPromotion: appliedPromoClient,
    };
    repository = new PrismaPriceQuoteRepository(prisma as never);
  });

  it('saves PriceQuote with BigInt monetary values and nested lines/charges', async () => {
    const branchPolicy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 0,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [],
      now,
    });

    const quote = new PricingCalculationDomainService().calculateQuote({
      organizationId: 'org-1',
      branchId: 'branch-1',
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.DELIVERY,
      requestedByUserId: 'user-1',
      allowNonOrderableItems: false,
      branchPolicy,
      now,
      status: PRICE_QUOTE_STATUS.ISSUED,
      lines: [
        {
          branchMenuItemId: 'bmi-1',
          quantity: 2,
          offering: {
            branchMenuItemId: 'bmi-1',
            menuItemId: 'mi-1',
            organizationId: 'org-1',
            branchId: 'branch-1',
            basePriceInToman: 250_000,
            priceOverrideInToman: 220_000,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    await repository.save(quote);

    expect(prisma.priceQuote.create).toHaveBeenCalledTimes(1);
    const callArg = prisma.priceQuote.create.mock.calls[0][0] as {
      data: {
        id: string;
        isPolicyConfigured: boolean;
        finalTotalInToman: bigint;
        lines: { create: Array<{ effectiveUnitPriceInToman: bigint }> };
      };
    };
    expect(callArg.data.id).toBe(quote.id);
    expect(callArg.data.isPolicyConfigured).toBe(true);
    expect(callArg.data.finalTotalInToman).toBe(440_000n);
    expect(callArg.data.lines.create[0].effectiveUnitPriceInToman).toBe(
      220_000n,
    );
  });

  it('reconstitutes persisted PriceQuote record into domain aggregate', async () => {
    prisma.priceQuote.findUnique.mockResolvedValue({
      id: 'quote-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      isPolicyConfigured: true,
      purpose: 'ORDER_CHECKOUT',
      fulfillmentType: 'DELIVERY',
      requestedByUserId: 'user-1',
      cartId: null,
      status: 'ISSUED',
      currency: 'TOMAN',
      itemsSubtotalInToman: 440_000n,
      chargesTotalInToman: 0n,
      taxRateBps: 0,
      taxCalculationBasis: 'ITEMS_SUBTOTAL',
      roundingMode: 'HALF_UP',
      taxableAmountInToman: 440_000n,
      taxAmountInToman: 0n,
      finalTotalInToman: 440_000n,
      orderableItemsCount: 1,
      unavailableItemsCount: 0,
      totalQuantity: 2,
      createdAt: now,
      lines: [
        {
          id: 'line-1',
          quoteId: 'quote-1',
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          quantity: 2,
          basePriceInToman: 250_000n,
          branchOverridePriceInToman: 220_000n,
          effectiveUnitPriceInToman: 220_000n,
          priceSource: 'BRANCH_OVERRIDE',
          lineTotalInToman: 440_000n,
          isOrderable: true,
          includedInSubtotal: true,
          unavailableReason: null,
          lineOrder: 0,
        },
      ],
      charges: [],
    });

    const quote = await repository.findById('quote-1');

    expect(quote).not.toBeNull();
    expect(quote?.isPolicyConfigured).toBe(true);
    expect(quote?.breakdown.finalTotal.amountInToman).toBe(440_000);
    expect(quote?.lines[0].resolvedPrice?.effectivePrice.amountInToman).toBe(
      220_000,
    );
  });
});
