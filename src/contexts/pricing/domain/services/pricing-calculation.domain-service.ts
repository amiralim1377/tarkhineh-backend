import {
  BranchPricingPolicy,
  type ExplicitChargeInput,
} from '../entities/branch-pricing-policy.entity.js';
import { PriceQuote } from '../entities/price-quote.entity.js';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PricingBranchMismatchError } from '../errors/pricing-branch-mismatch.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { PricingOfferingMismatchError } from '../errors/pricing-offering-mismatch.error.js';
import { PricingOfferingNotFoundError } from '../errors/pricing-offering-not-found.error.js';
import { PricingOfferingNotOrderableError } from '../errors/pricing-offering-not-orderable.error.js';
import { EffectivePriceResolutionPolicy } from '../policies/effective-price-resolution.policy.js';
import { RoundingPolicy } from '../policies/rounding.policy.js';
import {
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../types/fulfillment-type.type.js';
import {
  PRICE_QUOTE_STATUS,
  type PriceQuoteStatus,
} from '../types/price-quote-status.type.js';
import { PRICING_CURRENCY } from '../types/pricing-currency.type.js';
import {
  QUOTE_PURPOSE,
  type QuotePurpose,
} from '../types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import { Money } from '../value-objects/money.vo.js';
import { PriceBreakdown } from '../value-objects/price-breakdown.vo.js';
import { PricedLineItem } from '../value-objects/priced-line-item.vo.js';
import { PricingQuantity } from '../value-objects/pricing-quantity.vo.js';
import { TaxRate } from '../value-objects/tax-rate.vo.js';
import { TaxSummary } from '../value-objects/tax-summary.vo.js';

export interface PricedOfferingSource {
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly basePriceInToman: number;
  readonly priceOverrideInToman: number | null;
  readonly isOrderable: boolean;
  readonly unavailableReason: string | null;
}

export interface CalculatePriceQuoteLineInput {
  readonly branchMenuItemId: string;
  readonly quantity: number;
  readonly offering: PricedOfferingSource | null;
}

export interface CalculatePriceQuoteInput {
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly purpose: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly cartId?: string | null;
  readonly allowNonOrderableItems: boolean;
  readonly lines: readonly CalculatePriceQuoteLineInput[];
  readonly branchPolicy: BranchPricingPolicy | null;
  readonly explicitCharges?: readonly ExplicitChargeInput[];
  readonly status?: PriceQuoteStatus;
  readonly now: Date;
}

/**
 * Stateless Domain Service that executes Tarkhineh's authoritative pricing pipeline.
 */
export class PricingCalculationDomainService {
  calculateQuote(input: CalculatePriceQuoteInput): PriceQuote {
    const fulfillmentType =
      input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;

    if (!Object.values(FULFILLMENT_TYPE).includes(fulfillmentType)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.FULFILLMENT_TYPE_INVALID,
        `Unsupported fulfillment type "${String(fulfillmentType)}".`,
      );
    }

    if (!Array.isArray(input.lines)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.LINE_ITEMS_INVALID,
        'Pricing input lines must be an array.',
      );
    }

    const status = input.status ?? PRICE_QUOTE_STATUS.CALCULATED;
    const isPolicyConfigured = input.branchPolicy !== null;

    if (status === PRICE_QUOTE_STATUS.ISSUED && !isPolicyConfigured) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.POLICY_NOT_CONFIGURED,
        'Cannot issue an authoritative price quote for a branch without a configured pricing policy.',
      );
    }

    if (input.lines.length === 0) {
      if (input.purpose === QUOTE_PURPOSE.ORDER_CHECKOUT) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.EMPTY_ORDER_QUOTE,
          'Cannot calculate an order checkout quote with zero items.',
        );
      }

      if (input.branchId === null) {
        return PriceQuote.empty(input.now);
      }
    }

    const branchId = input.branchId?.trim() || null;
    if (branchId === null) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required when pricing non-empty line items.',
      );
    }

    const seenOfferingIds = new Set<string>();
    const pricedLines: PricedLineItem[] = [];
    const subtotalParts: Money[] = [];

    let orderableItemsCount = 0;
    let unavailableItemsCount = 0;
    let totalQuantity = 0;
    let resolvedOrganizationId = input.organizationId?.trim() || null;

    for (const lineInput of input.lines) {
      const branchMenuItemId = lineInput.branchMenuItemId?.trim();
      if (!branchMenuItemId) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
          'Branch menu item ID is required on every pricing line.',
        );
      }

      if (seenOfferingIds.has(branchMenuItemId)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_LINE_ITEM,
          `Duplicate branchMenuItemId "${branchMenuItemId}" in pricing calculation.`,
        );
      }
      seenOfferingIds.add(branchMenuItemId);

      const quantity = PricingQuantity.create(lineInput.quantity);
      totalQuantity += quantity.value;

      const offering = lineInput.offering;

      if (!offering) {
        if (!input.allowNonOrderableItems) {
          throw new PricingOfferingNotFoundError(branchMenuItemId);
        }

        unavailableItemsCount += 1;
        pricedLines.push(
          PricedLineItem.create({
            branchMenuItemId,
            menuItemId: null,
            quantity,
            resolvedPrice: null,
            lineTotal: null,
            isOrderable: false,
            includedInSubtotal: false,
            unavailableReason: 'OFFERING_NOT_FOUND',
          }),
        );
        continue;
      }

      const resolvedOfferingId = offering.branchMenuItemId?.trim() ?? '';
      if (resolvedOfferingId !== branchMenuItemId) {
        throw new PricingOfferingMismatchError(
          branchMenuItemId,
          resolvedOfferingId,
        );
      }

      if (offering.branchId !== branchId) {
        throw new PricingBranchMismatchError(branchId, offering.branchId);
      }

      if (resolvedOrganizationId === null) {
        resolvedOrganizationId = offering.organizationId;
      } else if (resolvedOrganizationId !== offering.organizationId) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
          'All priced offerings in a quote must belong to the same organization.',
        );
      }

      if (!offering.isOrderable && !input.allowNonOrderableItems) {
        throw new PricingOfferingNotOrderableError(
          branchMenuItemId,
          offering.unavailableReason ?? 'NOT_ORDERABLE',
        );
      }

      const resolvedPrice = EffectivePriceResolutionPolicy.resolve({
        basePriceInToman: offering.basePriceInToman,
        priceOverrideInToman: offering.priceOverrideInToman,
      });

      const lineTotal = resolvedPrice.effectivePrice
        .toMoney()
        .multiplyByInteger(quantity.value);

      const includedInSubtotal = offering.isOrderable;

      if (offering.isOrderable) {
        orderableItemsCount += 1;
        subtotalParts.push(lineTotal);
      } else {
        unavailableItemsCount += 1;
      }

      pricedLines.push(
        PricedLineItem.create({
          branchMenuItemId,
          menuItemId: offering.menuItemId,
          quantity,
          resolvedPrice,
          lineTotal,
          isOrderable: offering.isOrderable,
          includedInSubtotal,
          unavailableReason: offering.unavailableReason,
        }),
      );
    }

    const currency = PRICING_CURRENCY.TOMAN;
    const itemsSubtotal = Money.sum(subtotalParts, currency);
    const hasOrderableItems = orderableItemsCount > 0;

    if (input.branchPolicy !== null) {
      if (input.branchPolicy.branchId !== branchId) {
        throw new PricingBranchMismatchError(
          branchId,
          input.branchPolicy.branchId,
        );
      }

      if (
        resolvedOrganizationId !== null &&
        input.branchPolicy.organizationId !== resolvedOrganizationId
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
          'Branch pricing policy organization does not match offerings organization.',
        );
      }
    }

    const effectivePolicy =
      input.branchPolicy ??
      (resolvedOrganizationId !== null
        ? BranchPricingPolicy.defaultForBranch(
            resolvedOrganizationId,
            branchId,
            input.now,
          )
        : null);

    let appliedCharges;
    if (effectivePolicy) {
      appliedCharges = effectivePolicy.resolveApplicableCharges({
        fulfillmentType,
        hasOrderableItems,
        explicitCharges: input.explicitCharges,
      });
    } else {
      BranchPricingPolicy.validateExplicitCharges(input.explicitCharges);
      appliedCharges = Object.freeze([]);
    }

    const chargesTotal = Money.sum(
      appliedCharges.map((charge) => charge.amount),
      currency,
    );

    const taxRate = effectivePolicy?.taxRate ?? TaxRate.zero();

    const taxBasis =
      effectivePolicy?.taxCalculationBasis ??
      TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL;

    if (!Object.values(TAX_CALCULATION_BASIS).includes(taxBasis)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TAX_CALCULATION_BASIS_INVALID,
        `Unsupported tax calculation basis "${String(taxBasis)}".`,
      );
    }

    const roundingMode =
      effectivePolicy?.roundingMode ?? ROUNDING_MODE.HALF_UP;

    RoundingPolicy.assertValidMode(roundingMode);

    const taxableChargesTotal = Money.sum(
      appliedCharges
        .filter((charge) => charge.taxable)
        .map((charge) => charge.amount),
      currency,
    );

    const taxableAmount =
      taxBasis === TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL
        ? itemsSubtotal
        : itemsSubtotal.add(taxableChargesTotal);

    const taxAmount = taxRate.calculateTaxAmount(taxableAmount, roundingMode);

    const taxSummary = TaxSummary.create({
      taxRate,
      basis: taxBasis,
      roundingMode,
      taxableAmount,
      taxAmount,
    });

    const finalTotal = itemsSubtotal.add(chargesTotal).add(taxAmount);

    const breakdown = PriceBreakdown.create({
      currency,
      itemsSubtotal,
      charges: appliedCharges,
      chargesTotal,
      taxSummary,
      finalTotal,
      orderableItemsCount,
      unavailableItemsCount,
      totalQuantity,
    });

    return PriceQuote.create({
      organizationId: resolvedOrganizationId,
      branchId,
      isPolicyConfigured,
      purpose: input.purpose,
      fulfillmentType,
      requestedByUserId: input.requestedByUserId,
      cartId: input.cartId,
      lines: pricedLines,
      breakdown,
      status,
      createdAt: input.now,
    });
  }
}
