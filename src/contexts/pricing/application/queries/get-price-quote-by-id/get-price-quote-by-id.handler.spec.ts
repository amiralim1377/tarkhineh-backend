import { describe, expect, it, vi } from 'vitest';
import { PriceQuote } from '../../../domain/entities/price-quote.entity.js';
import { EffectivePriceResolutionPolicy } from '../../../domain/policies/effective-price-resolution.policy.js';
import { FULFILLMENT_TYPE } from '../../../domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../../domain/types/price-quote-status.type.js';
import { PRICING_CURRENCY } from '../../../domain/types/pricing-currency.type.js';
import { QUOTE_PURPOSE } from '../../../domain/types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../../domain/types/tax-calculation-basis.type.js';
import { Money } from '../../../domain/value-objects/money.vo.js';
import { PriceBreakdown } from '../../../domain/value-objects/price-breakdown.vo.js';
import { PricedLineItem } from '../../../domain/value-objects/priced-line-item.vo.js';
import { PricingQuantity } from '../../../domain/value-objects/pricing-quantity.vo.js';
import { TaxRate } from '../../../domain/value-objects/tax-rate.vo.js';
import { TaxSummary } from '../../../domain/value-objects/tax-summary.vo.js';
import { PriceQuoteNotFoundError } from '../../errors/price-quote-not-found.error.js';
import { PricingForbiddenError } from '../../errors/pricing-forbidden.error.js';
import type { PriceQuoteRepository } from '../../ports/price-quote.repository.port.js';
import type { PricingPolicyAuthorizationPort } from '../../ports/pricing-policy-authorization.port.js';
import { GetPriceQuoteByIdHandler } from './get-price-quote-by-id.handler.js';
import { GetPriceQuoteByIdQuery } from './get-price-quote-by-id.query.js';

function createIssuedQuote(requestedByUserId: string | null): PriceQuote {
  const resolvedPrice = EffectivePriceResolutionPolicy.resolve({
    basePriceInToman: 200_000,
    priceOverrideInToman: null,
  });
  const subtotal = Money.fromToman(200_000);
  const zero = Money.zero();
  const taxSummary = TaxSummary.create({
    taxRate: TaxRate.zero(),
    basis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
    roundingMode: ROUNDING_MODE.HALF_UP,
    taxableAmount: subtotal,
    taxAmount: zero,
  });
  const breakdown = PriceBreakdown.create({
    currency: PRICING_CURRENCY.TOMAN,
    itemsSubtotal: subtotal,
    charges: [],
    chargesTotal: zero,
    taxSummary,
    finalTotal: subtotal,
    orderableItemsCount: 1,
    unavailableItemsCount: 0,
    totalQuantity: 1,
  });

  return PriceQuote.create({
    organizationId: 'org-1',
    branchId: 'branch-1',
    isPolicyConfigured: true,
    purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
    fulfillmentType: FULFILLMENT_TYPE.PICKUP,
    requestedByUserId,
    lines: [
      PricedLineItem.create({
        branchMenuItemId: 'bmi-1',
        menuItemId: 'mi-1',
        quantity: PricingQuantity.create(1),
        resolvedPrice,
        lineTotal: subtotal,
        isOrderable: true,
        includedInSubtotal: true,
        unavailableReason: null,
      }),
    ],
    breakdown,
    status: PRICE_QUOTE_STATUS.ISSUED,
  });
}

describe('GetPriceQuoteByIdHandler', () => {
  it('allows owner or authorized branch reader and rejects unrelated actors', async () => {
    const quote = createIssuedQuote('owner-user');
    const quoteRepository: PriceQuoteRepository = {
      findById: vi.fn().mockResolvedValue(quote),
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      save: vi.fn(),
    };
    const authorizationPort: PricingPolicyAuthorizationPort = {
      canReadBranchPricingPolicy: vi.fn().mockResolvedValue(false),
      canManageBranchPricingPolicy: vi.fn(),
    };

    const handler = new GetPriceQuoteByIdHandler(
      quoteRepository,
      authorizationPort,
    );

    const ownerView = await handler.execute(
      new GetPriceQuoteByIdQuery({
        quoteId: quote.id,
        actorUserId: 'owner-user',
      }),
    );
    expect(ownerView.quoteId).toBe(quote.id);

    await expect(
      handler.execute(
        new GetPriceQuoteByIdQuery({
          quoteId: quote.id,
          actorUserId: 'stranger-user',
        }),
      ),
    ).rejects.toThrow(PricingForbiddenError);

    vi.mocked(authorizationPort.canReadBranchPricingPolicy).mockResolvedValue(
      true,
    );
    const managerView = await handler.execute(
      new GetPriceQuoteByIdQuery({
        quoteId: quote.id,
        actorUserId: 'branch-manager',
      }),
    );
    expect(managerView.quoteId).toBe(quote.id);

    vi.mocked(quoteRepository.findById).mockResolvedValue(null);
    await expect(
      handler.execute(
        new GetPriceQuoteByIdQuery({
          quoteId: 'missing-quote',
          actorUserId: 'owner-user',
        }),
      ),
    ).rejects.toThrow(PriceQuoteNotFoundError);
  });
});
