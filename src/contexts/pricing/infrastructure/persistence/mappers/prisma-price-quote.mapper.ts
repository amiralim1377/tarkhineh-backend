import { randomUUID } from 'node:crypto';
import { PriceQuote } from '../../../domain/entities/price-quote.entity.js';
import type { ChargeType } from '../../../domain/types/charge-type.type.js';
import type { FulfillmentType } from '../../../domain/types/fulfillment-type.type.js';
import type { PriceQuoteStatus } from '../../../domain/types/price-quote-status.type.js';
import type { PriceSource } from '../../../domain/types/price-source.type.js';
import type { PricingCurrency } from '../../../domain/types/pricing-currency.type.js';
import type { QuotePurpose } from '../../../domain/types/quote-purpose.type.js';
import type { RoundingMode } from '../../../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../../../domain/types/tax-calculation-basis.type.js';
import { AppliedCharge } from '../../../domain/value-objects/applied-charge.vo.js';
import { Money } from '../../../domain/value-objects/money.vo.js';
import { PriceBreakdown } from '../../../domain/value-objects/price-breakdown.vo.js';
import { PricedLineItem } from '../../../domain/value-objects/priced-line-item.vo.js';
import { PricingQuantity } from '../../../domain/value-objects/pricing-quantity.vo.js';
import { ResolvedUnitPrice } from '../../../domain/value-objects/resolved-unit-price.vo.js';
import { TaxRate } from '../../../domain/value-objects/tax-rate.vo.js';
import { TaxSummary } from '../../../domain/value-objects/tax-summary.vo.js';
import { UnitPrice } from '../../../domain/value-objects/unit-price.vo.js';

export interface PrismaPriceQuoteLineRecord {
  readonly id: string;
  readonly quoteId: string;
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly basePriceInToman: bigint | null;
  readonly branchOverridePriceInToman: bigint | null;
  readonly effectiveUnitPriceInToman: bigint | null;
  readonly priceSource: PriceSource | null;
  readonly lineTotalInToman: bigint | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
  readonly lineOrder: number;
}

export interface PrismaPriceQuoteChargeRecord {
  readonly id: string;
  readonly quoteId: string;
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: bigint;
  readonly taxable: boolean;
  readonly chargeOrder: number;
}

export interface PrismaPriceQuoteRecord {
  readonly id: string;
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly isPolicyConfigured: boolean;
  readonly purpose: QuotePurpose;
  readonly fulfillmentType: FulfillmentType;
  readonly requestedByUserId: string | null;
  readonly cartId: string | null;
  readonly status: PriceQuoteStatus;
  readonly currency: PricingCurrency;
  readonly itemsSubtotalInToman: bigint;
  readonly chargesTotalInToman: bigint;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly taxableAmountInToman: bigint;
  readonly taxAmountInToman: bigint;
  readonly finalTotalInToman: bigint;
  readonly orderableItemsCount: number;
  readonly unavailableItemsCount: number;
  readonly totalQuantity: number;
  readonly createdAt: Date;
  readonly lines: readonly PrismaPriceQuoteLineRecord[];
  readonly charges: readonly PrismaPriceQuoteChargeRecord[];
}

function toSafeNumber(value: bigint, field: string, recordId: string): number {
  const num = Number(value);
  if (!Number.isSafeInteger(num)) {
    throw new RangeError(
      `Persisted pricing field "${field}" exceeds safe integer range. Record ID: ${recordId}`,
    );
  }
  return num;
}

export class PrismaPriceQuoteMapper {
  static toDomain(record: PrismaPriceQuoteRecord): PriceQuote {
    const lines = record.lines.map((line) => {
      const resolvedPrice =
        line.basePriceInToman !== null &&
        line.effectiveUnitPriceInToman !== null &&
        line.priceSource !== null
          ? ResolvedUnitPrice.create({
              basePrice: UnitPrice.create(
                toSafeNumber(
                  line.basePriceInToman,
                  'basePriceInToman',
                  line.id,
                ),
              ),
              branchOverridePrice:
                line.branchOverridePriceInToman === null
                  ? null
                  : UnitPrice.create(
                      toSafeNumber(
                        line.branchOverridePriceInToman,
                        'branchOverridePriceInToman',
                        line.id,
                      ),
                    ),
              effectivePrice: UnitPrice.create(
                toSafeNumber(
                  line.effectiveUnitPriceInToman,
                  'effectiveUnitPriceInToman',
                  line.id,
                ),
              ),
              source: line.priceSource,
            })
          : null;

      const lineTotal =
        line.lineTotalInToman === null
          ? null
          : Money.fromToman(
              toSafeNumber(line.lineTotalInToman, 'lineTotalInToman', line.id),
            );

      return PricedLineItem.create({
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: PricingQuantity.create(line.quantity),
        resolvedPrice,
        lineTotal,
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason: line.unavailableReason,
      });
    });

    const charges = record.charges.map((charge) =>
      AppliedCharge.create({
        code: charge.code,
        type: charge.type,
        label: charge.label,
        amount: Money.fromToman(
          toSafeNumber(charge.amountInToman, 'amountInToman', charge.id),
        ),
        taxable: charge.taxable,
      }),
    );

    const taxSummary = TaxSummary.create({
      taxRate: TaxRate.fromBasisPoints(record.taxRateBps),
      basis: record.taxCalculationBasis,
      roundingMode: record.roundingMode,
      taxableAmount: Money.fromToman(
        toSafeNumber(
          record.taxableAmountInToman,
          'taxableAmountInToman',
          record.id,
        ),
      ),
      taxAmount: Money.fromToman(
        toSafeNumber(record.taxAmountInToman, 'taxAmountInToman', record.id),
      ),
    });

    const breakdown = PriceBreakdown.create({
      currency: record.currency,
      itemsSubtotal: Money.fromToman(
        toSafeNumber(
          record.itemsSubtotalInToman,
          'itemsSubtotalInToman',
          record.id,
        ),
      ),
      charges,
      chargesTotal: Money.fromToman(
        toSafeNumber(
          record.chargesTotalInToman,
          'chargesTotalInToman',
          record.id,
        ),
      ),
      taxSummary,
      finalTotal: Money.fromToman(
        toSafeNumber(record.finalTotalInToman, 'finalTotalInToman', record.id),
      ),
      orderableItemsCount: record.orderableItemsCount,
      unavailableItemsCount: record.unavailableItemsCount,
      totalQuantity: record.totalQuantity,
    });

    return PriceQuote.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      isPolicyConfigured: record.isPolicyConfigured,
      purpose: record.purpose,
      fulfillmentType: record.fulfillmentType,
      requestedByUserId: record.requestedByUserId,
      cartId: record.cartId,
      lines,
      breakdown,
      status: record.status,
      createdAt: record.createdAt,
    });
  }

  static toPersistence(quote: PriceQuote) {
    return {
      id: quote.id,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      isPolicyConfigured: quote.isPolicyConfigured,
      purpose: quote.purpose,
      fulfillmentType: quote.fulfillmentType,
      requestedByUserId: quote.requestedByUserId,
      cartId: quote.cartId,
      status: quote.status,
      currency: quote.breakdown.currency,
      itemsSubtotalInToman: BigInt(quote.breakdown.itemsSubtotal.amountInToman),
      chargesTotalInToman: BigInt(quote.breakdown.chargesTotal.amountInToman),
      taxRateBps: quote.breakdown.taxSummary.taxRate.basisPoints,
      taxCalculationBasis: quote.breakdown.taxSummary.basis,
      roundingMode: quote.breakdown.taxSummary.roundingMode,
      taxableAmountInToman: BigInt(
        quote.breakdown.taxSummary.taxableAmount.amountInToman,
      ),
      taxAmountInToman: BigInt(
        quote.breakdown.taxSummary.taxAmount.amountInToman,
      ),
      finalTotalInToman: BigInt(quote.breakdown.finalTotal.amountInToman),
      orderableItemsCount: quote.breakdown.orderableItemsCount,
      unavailableItemsCount: quote.breakdown.unavailableItemsCount,
      totalQuantity: quote.breakdown.totalQuantity,
      createdAt: quote.createdAt,
      lines: quote.lines.map((line, index) => ({
        id: randomUUID(),
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: line.quantity.value,
        basePriceInToman: line.resolvedPrice
          ? BigInt(line.resolvedPrice.basePrice.amountInToman)
          : null,
        branchOverridePriceInToman:
          line.resolvedPrice?.branchOverridePrice
            ? BigInt(line.resolvedPrice.branchOverridePrice.amountInToman)
            : null,
        effectiveUnitPriceInToman: line.resolvedPrice
          ? BigInt(line.resolvedPrice.effectivePrice.amountInToman)
          : null,
        priceSource: line.resolvedPrice?.source ?? null,
        lineTotalInToman: line.lineTotal
          ? BigInt(line.lineTotal.amountInToman)
          : null,
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason: line.unavailableReason,
        lineOrder: index,
      })),
      charges: quote.breakdown.charges.map((charge, index) => ({
        id: randomUUID(),
        code: charge.code,
        type: charge.type,
        label: charge.label,
        amountInToman: BigInt(charge.amount.amountInToman),
        taxable: charge.taxable,
        chargeOrder: index,
      })),
    };
  }
}
