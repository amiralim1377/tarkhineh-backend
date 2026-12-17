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
import {
  AppliedPromotionSnapshot,
  PromotionLineAllocationSnapshot,
  type AppliedPromotionActivationSource,
  type AppliedPromotionApplicationBasis,
  type AppliedPromotionEffectType,
  type AppliedPromotionStackingMode,
  type AppliedPromotionTargetType,
} from '../../../domain/value-objects/applied-promotion-snapshot.vo.js';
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
  readonly lineDiscountTotalInToman: bigint | null;
  readonly orderDiscountAllocatedInToman: bigint | null;
  readonly totalDiscountInToman: bigint | null;
  readonly discountedLineTotalInToman: bigint | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: string | null;
  readonly lineOrder: number;
}

export interface PrismaPriceQuotePromotionLineAllocationRecord {
  readonly id: string;
  readonly appliedPromotionId: string;
  readonly quoteLineId: string;
  readonly branchMenuItemId: string;
  readonly allocatedDiscountInToman: bigint;
  readonly allocationOrder: number;
}

export interface PrismaPriceQuoteAppliedPromotionRecord {
  readonly id: string;
  readonly quoteId: string;
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationSource: string;
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: string;
  readonly effectType: string;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: bigint | null;
  readonly applicationBasis: string | null;
  readonly maxDiscountAmountInToman: bigint | null;
  readonly priority: number;
  readonly stackingMode: string;
  readonly exclusivityGroup: string | null;
  readonly discountAmountInToman: bigint;
  readonly applicationOrder: number;
  readonly lineAllocations: readonly PrismaPriceQuotePromotionLineAllocationRecord[];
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
  readonly usageReservationKey: string | null;
  readonly idempotencyKey: string | null;
  readonly requestFingerprint: string | null;
  readonly status: PriceQuoteStatus;
  readonly currency: PricingCurrency;
  readonly itemsSubtotalInToman: bigint;
  readonly lineDiscountsTotalInToman: bigint;
  readonly orderDiscountsTotalInToman: bigint;
  readonly discountsTotalInToman: bigint;
  readonly discountedItemsSubtotalInToman: bigint;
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
  readonly appliedPromotions: readonly PrismaPriceQuoteAppliedPromotionRecord[];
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
        line.lineTotalInToman == null
          ? null
          : Money.fromToman(
              toSafeNumber(line.lineTotalInToman, 'lineTotalInToman', line.id),
            );

      const lineDiscountTotal =
        line.lineDiscountTotalInToman == null
          ? null
          : Money.fromToman(
              toSafeNumber(
                line.lineDiscountTotalInToman,
                'lineDiscountTotalInToman',
                line.id,
              ),
            );

      const orderDiscountAllocated =
        line.orderDiscountAllocatedInToman == null
          ? null
          : Money.fromToman(
              toSafeNumber(
                line.orderDiscountAllocatedInToman,
                'orderDiscountAllocatedInToman',
                line.id,
              ),
            );

      const totalDiscount =
        line.totalDiscountInToman == null
          ? null
          : Money.fromToman(
              toSafeNumber(
                line.totalDiscountInToman,
                'totalDiscountInToman',
                line.id,
              ),
            );

      const discountedLineTotal =
        line.discountedLineTotalInToman == null
          ? null
          : Money.fromToman(
              toSafeNumber(
                line.discountedLineTotalInToman,
                'discountedLineTotalInToman',
                line.id,
              ),
            );

      return PricedLineItem.create({
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: PricingQuantity.create(line.quantity),
        resolvedPrice,
        lineTotal,
        lineDiscountTotal,
        orderDiscountAllocated,
        totalDiscount,
        discountedLineTotal,
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason: line.unavailableReason,
      });
    });

    const appliedPromotions = (record.appliedPromotions ?? []).map((promo) =>
      AppliedPromotionSnapshot.create({
        promotionId: promo.promotionId,
        promotionName: promo.promotionName,
        promotionVersion: promo.promotionVersion,
        campaignId: promo.campaignId,
        campaignName: promo.campaignName,
        activationSource:
          promo.activationSource as AppliedPromotionActivationSource,
        couponId: promo.couponId,
        couponCode: promo.couponCode,
        targetType: promo.targetType as AppliedPromotionTargetType,
        effectType: promo.effectType as AppliedPromotionEffectType,
        percentageBps: promo.percentageBps,
        fixedAmountInToman:
          promo.fixedAmountInToman === null
            ? null
            : toSafeNumber(
                promo.fixedAmountInToman,
                'fixedAmountInToman',
                promo.id,
              ),
        applicationBasis:
          promo.applicationBasis as AppliedPromotionApplicationBasis | null,
        maxDiscountAmountInToman:
          promo.maxDiscountAmountInToman === null
            ? null
            : toSafeNumber(
                promo.maxDiscountAmountInToman,
                'maxDiscountAmountInToman',
                promo.id,
              ),
        priority: promo.priority,
        stackingMode: promo.stackingMode as AppliedPromotionStackingMode,
        exclusivityGroup: promo.exclusivityGroup,
        discountAmount: Money.fromToman(
          toSafeNumber(
            promo.discountAmountInToman,
            'discountAmountInToman',
            promo.id,
          ),
        ),
        lineAllocations: promo.lineAllocations.map((allocation) =>
          PromotionLineAllocationSnapshot.create({
            branchMenuItemId: allocation.branchMenuItemId,
            allocatedDiscount: Money.fromToman(
              toSafeNumber(
                allocation.allocatedDiscountInToman,
                'allocatedDiscountInToman',
                allocation.id,
              ),
            ),
          }),
        ),
      }),
    );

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
      lineDiscountsTotal: Money.fromToman(
        toSafeNumber(
          record.lineDiscountsTotalInToman ?? 0n,
          'lineDiscountsTotalInToman',
          record.id,
        ),
      ),
      orderDiscountsTotal: Money.fromToman(
        toSafeNumber(
          record.orderDiscountsTotalInToman ?? 0n,
          'orderDiscountsTotalInToman',
          record.id,
        ),
      ),
      discountsTotal: Money.fromToman(
        toSafeNumber(
          record.discountsTotalInToman ?? 0n,
          'discountsTotalInToman',
          record.id,
        ),
      ),
      discountedItemsSubtotal: Money.fromToman(
        toSafeNumber(
          record.discountedItemsSubtotalInToman ?? record.itemsSubtotalInToman,
          'discountedItemsSubtotalInToman',
          record.id,
        ),
      ),
      appliedPromotions,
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
      usageReservationKey: record.usageReservationKey,
      idempotencyKey: record.idempotencyKey,
      requestFingerprint: record.requestFingerprint,
      lines,
      breakdown,
      status: record.status,
      createdAt: record.createdAt,
    });
  }

  static toPersistence(quote: PriceQuote) {
    const persistedLines = quote.lines.map((line, index) => ({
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
      lineDiscountTotalInToman: line.lineDiscountTotal
        ? BigInt(line.lineDiscountTotal.amountInToman)
        : null,
      orderDiscountAllocatedInToman: line.orderDiscountAllocated
        ? BigInt(line.orderDiscountAllocated.amountInToman)
        : null,
      totalDiscountInToman: line.totalDiscount
        ? BigInt(line.totalDiscount.amountInToman)
        : null,
      discountedLineTotalInToman: line.discountedLineTotal
        ? BigInt(line.discountedLineTotal.amountInToman)
        : null,
      isOrderable: line.isOrderable,
      includedInSubtotal: line.includedInSubtotal,
      unavailableReason: line.unavailableReason,
      lineOrder: index,
    }));

    const lineIdByBranchMenuItemId = new Map(
      persistedLines.map((line) => [line.branchMenuItemId, line.id]),
    );

    return {
      id: quote.id,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      isPolicyConfigured: quote.isPolicyConfigured,
      purpose: quote.purpose,
      fulfillmentType: quote.fulfillmentType,
      requestedByUserId: quote.requestedByUserId,
      cartId: quote.cartId,
      usageReservationKey: quote.usageReservationKey,
      idempotencyKey: quote.idempotencyKey,
      requestFingerprint: quote.requestFingerprint,
      status: quote.status,
      currency: quote.breakdown.currency,
      itemsSubtotalInToman: BigInt(quote.breakdown.itemsSubtotal.amountInToman),
      lineDiscountsTotalInToman: BigInt(
        quote.breakdown.lineDiscountsTotal.amountInToman,
      ),
      orderDiscountsTotalInToman: BigInt(
        quote.breakdown.orderDiscountsTotal.amountInToman,
      ),
      discountsTotalInToman: BigInt(
        quote.breakdown.discountsTotal.amountInToman,
      ),
      discountedItemsSubtotalInToman: BigInt(
        quote.breakdown.discountedItemsSubtotal.amountInToman,
      ),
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
      lines: persistedLines,
      charges: quote.breakdown.charges.map((charge, index) => ({
        id: randomUUID(),
        code: charge.code,
        type: charge.type,
        label: charge.label,
        amountInToman: BigInt(charge.amount.amountInToman),
        taxable: charge.taxable,
        chargeOrder: index,
      })),
      appliedPromotions: quote.breakdown.appliedPromotions.map(
        (promo, promoIndex) => {
          const appliedPromotionId = randomUUID();
          return {
            id: appliedPromotionId,
            quoteId: quote.id,
            promotionId: promo.promotionId,
            promotionName: promo.promotionName,
            promotionVersion: promo.promotionVersion,
            campaignId: promo.campaignId,
            campaignName: promo.campaignName,
            activationSource: promo.activationSource,
            couponId: promo.couponId,
            couponCode: promo.couponCode,
            targetType: promo.targetType,
            effectType: promo.effectType,
            percentageBps: promo.percentageBps,
            fixedAmountInToman:
              promo.fixedAmountInToman !== null
                ? BigInt(promo.fixedAmountInToman)
                : null,
            applicationBasis: promo.applicationBasis,
            maxDiscountAmountInToman:
              promo.maxDiscountAmountInToman !== null
                ? BigInt(promo.maxDiscountAmountInToman)
                : null,
            priority: promo.priority,
            stackingMode: promo.stackingMode,
            exclusivityGroup: promo.exclusivityGroup,
            discountAmountInToman: BigInt(promo.discountAmount.amountInToman),
            applicationOrder: promoIndex,
            lineAllocations: promo.lineAllocations.map((allocation, allocIdx) => {
              const quoteLineId = lineIdByBranchMenuItemId.get(
                allocation.branchMenuItemId,
              );
              if (!quoteLineId) {
                throw new Error(
                  `Missing persisted quoteLineId for branchMenuItemId "${allocation.branchMenuItemId}".`,
                );
              }
              return {
                id: randomUUID(),
                quoteLineId,
                branchMenuItemId: allocation.branchMenuItemId,
                allocatedDiscountInToman: BigInt(
                  allocation.allocatedDiscount.amountInToman,
                ),
                allocationOrder: allocIdx,
              };
            }),
          };
        },
      ),
    };
  }
}
