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
import { DiscountAllocationPolicy } from '../policies/discount-allocation.policy.js';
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
import {
  ROUNDING_MODE,
  type RoundingMode,
} from '../types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../types/tax-calculation-basis.type.js';
import {
  AppliedPromotionSnapshot,
  PromotionLineAllocationSnapshot,
  type AppliedPromotionActivationSource,
  type AppliedPromotionApplicationBasis,
  type AppliedPromotionEffectType,
  type AppliedPromotionStackingMode,
  type AppliedPromotionTargetType,
} from '../value-objects/applied-promotion-snapshot.vo.js';
import { Money } from '../value-objects/money.vo.js';
import { PriceBreakdown } from '../value-objects/price-breakdown.vo.js';
import { PricedLineItem } from '../value-objects/priced-line-item.vo.js';
import { PricingQuantity } from '../value-objects/pricing-quantity.vo.js';
import { TaxRate } from '../value-objects/tax-rate.vo.js';
import { TaxSummary } from '../value-objects/tax-summary.vo.js';

export interface PricingDiscountInstructionInput {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion?: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationSource: AppliedPromotionActivationSource;
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: AppliedPromotionTargetType;
  readonly eligibleBranchMenuItemIds: readonly string[];
  readonly effectType: AppliedPromotionEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: AppliedPromotionApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly priority: number;
  readonly stackingMode: AppliedPromotionStackingMode;
  readonly exclusivityGroup: string | null;
}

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
  readonly id?: string;
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly purpose: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly cartId?: string | null;
  readonly usageReservationKey?: string | null;
  readonly idempotencyKey?: string | null;
  readonly requestFingerprint?: string | null;
  readonly allowNonOrderableItems: boolean;
  readonly lines: readonly CalculatePriceQuoteLineInput[];
  readonly branchPolicy: BranchPricingPolicy | null;
  readonly explicitCharges?: readonly ExplicitChargeInput[];
  readonly discountInstructions?: readonly PricingDiscountInstructionInput[];
  readonly status?: PriceQuoteStatus;
  readonly now: Date;
}

export interface ResolvedBaseEvaluationLine {
  readonly branchMenuItemId: string;
  readonly menuItemId: string | null;
  readonly quantity: number;
  readonly isOrderable: boolean;
}

export interface ResolvedBaseQuoteEvaluationContext {
  readonly organizationId: string | null;
  readonly itemsSubtotalInToman: number;
  readonly orderableItemsCount: number;
  readonly lines: readonly ResolvedBaseEvaluationLine[];
}

interface ResolvedBaseLinesResult {
  readonly resolvedOrganizationId: string | null;
  readonly pricedLines: readonly PricedLineItem[];
  readonly itemsSubtotal: Money;
  readonly orderableItemsCount: number;
  readonly unavailableItemsCount: number;
  readonly totalQuantity: number;
}

/**
 * Stateless Domain Service that executes Tarkhineh's authoritative pricing pipeline.
 */
export class PricingCalculationDomainService {
  resolveEvaluationContext(input: {
    readonly organizationId: string | null;
    readonly branchId: string | null;
    readonly allowNonOrderableItems: boolean;
    readonly lines: readonly CalculatePriceQuoteLineInput[];
  }): ResolvedBaseQuoteEvaluationContext {
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
      return {
        organizationId: input.organizationId?.trim() || null,
        itemsSubtotalInToman: 0,
        orderableItemsCount: 0,
        lines: [],
      };
    }

    const branchId = input.branchId?.trim() || null;
    if (branchId === null) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required when pricing non-empty line items.',
      );
    }

    const base = this.resolveBaseLines({
      organizationId: input.organizationId,
      branchId,
      allowNonOrderableItems: input.allowNonOrderableItems,
      lines: input.lines,
    });

    return {
      organizationId: base.resolvedOrganizationId,
      itemsSubtotalInToman: base.itemsSubtotal.amountInToman,
      orderableItemsCount: base.orderableItemsCount,
      lines: base.pricedLines.map((line) => ({
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: line.quantity.value,
        isOrderable: line.isOrderable,
      })),
    };
  }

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

    const base = this.resolveBaseLines({
      organizationId: input.organizationId,
      branchId,
      allowNonOrderableItems: input.allowNonOrderableItems,
      lines: input.lines,
    });

    const currency = PRICING_CURRENCY.TOMAN;
    const {
      resolvedOrganizationId,
      pricedLines,
      itemsSubtotal,
      orderableItemsCount,
      unavailableItemsCount,
      totalQuantity,
    } = base;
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

    const discountResult = this.applyDiscountInstructions({
      baseLines: pricedLines,
      instructions: input.discountInstructions ?? [],
      roundingMode,
      currency,
    });

    const taxableAmount =
      taxBasis === TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL
        ? discountResult.discountedItemsSubtotal
        : discountResult.discountedItemsSubtotal.add(taxableChargesTotal);

    const taxAmount = taxRate.calculateTaxAmount(taxableAmount, roundingMode);

    const taxSummary = TaxSummary.create({
      taxRate,
      basis: taxBasis,
      roundingMode,
      taxableAmount,
      taxAmount,
    });

    const finalTotal = discountResult.discountedItemsSubtotal
      .add(chargesTotal)
      .add(taxAmount);

    const breakdown = PriceBreakdown.create({
      currency,
      itemsSubtotal,
      lineDiscountsTotal: discountResult.lineDiscountsTotal,
      orderDiscountsTotal: discountResult.orderDiscountsTotal,
      discountsTotal: discountResult.discountsTotal,
      discountedItemsSubtotal: discountResult.discountedItemsSubtotal,
      appliedPromotions: discountResult.appliedPromotions,
      charges: appliedCharges,
      chargesTotal,
      taxSummary,
      finalTotal,
      orderableItemsCount,
      unavailableItemsCount,
      totalQuantity,
    });

    return PriceQuote.create({
      id: input.id,
      organizationId: resolvedOrganizationId,
      branchId,
      isPolicyConfigured,
      purpose: input.purpose,
      fulfillmentType,
      requestedByUserId: input.requestedByUserId,
      cartId: input.cartId,
      usageReservationKey: input.usageReservationKey,
      idempotencyKey: input.idempotencyKey,
      requestFingerprint: input.requestFingerprint,
      lines: discountResult.finalLines,
      breakdown,
      status,
      createdAt: input.now,
    });
  }

  private applyDiscountInstructions(input: {
    readonly baseLines: readonly PricedLineItem[];
    readonly instructions: readonly PricingDiscountInstructionInput[];
    readonly roundingMode: RoundingMode;
    readonly currency: typeof PRICING_CURRENCY.TOMAN;
  }): {
    readonly finalLines: readonly PricedLineItem[];
    readonly lineDiscountsTotal: Money;
    readonly orderDiscountsTotal: Money;
    readonly discountsTotal: Money;
    readonly discountedItemsSubtotal: Money;
    readonly appliedPromotions: readonly AppliedPromotionSnapshot[];
  } {
    const { baseLines, instructions, roundingMode, currency } = input;

    if (instructions.length === 0) {
      const zero = Money.zero(currency);
      const itemsSubtotal = Money.sum(
        baseLines
          .filter((line) => line.includedInSubtotal && line.lineTotal !== null)
          .map((line) => line.lineTotal!),
        currency,
      );
      return {
        finalLines: baseLines,
        lineDiscountsTotal: zero,
        orderDiscountsTotal: zero,
        discountsTotal: zero,
        discountedItemsSubtotal: itemsSubtotal,
        appliedPromotions: [],
      };
    }

    const lineOrderById = new Map<string, number>();
    const quantityById = new Map<string, number>();
    const remainingById = new Map<string, bigint>();
    const lineDiscountAccum = new Map<string, bigint>();
    const orderDiscountAccum = new Map<string, bigint>();

    baseLines.forEach((line, index) => {
      if (line.includedInSubtotal && line.lineTotal !== null) {
        lineOrderById.set(line.branchMenuItemId, index);
        quantityById.set(line.branchMenuItemId, line.quantity.value);
        remainingById.set(
          line.branchMenuItemId,
          BigInt(line.lineTotal.amountInToman),
        );
        lineDiscountAccum.set(line.branchMenuItemId, 0n);
        orderDiscountAccum.set(line.branchMenuItemId, 0n);
      }
    });

    const seenPromotionIds = new Set<string>();
    for (const instruction of instructions) {
      if (seenPromotionIds.has(instruction.promotionId)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_PROMOTION_ID,
          `Duplicate promotion instruction "${instruction.promotionId}".`,
        );
      }
      seenPromotionIds.add(instruction.promotionId);
    }

    const appliedPromotions: AppliedPromotionSnapshot[] = [];
    let totalLineDiscountBigInt = 0n;
    let totalOrderDiscountBigInt = 0n;

    // Single deterministic sequential instruction pipeline honoring Promotion stacking precedence
    // across PRODUCT, CATEGORY, and ORDER targets.
    for (const instruction of instructions) {
      if (instruction.targetType === 'ORDER') {
        const remainingLines: Array<{
          readonly branchMenuItemId: string;
          readonly lineOrder: number;
          readonly remaining: bigint;
        }> = [];
        let currentRemainingTotal = 0n;

        for (const line of baseLines) {
          if (!line.includedInSubtotal) {
            continue;
          }
          const remaining = remainingById.get(line.branchMenuItemId) ?? 0n;
          if (remaining > 0n) {
            remainingLines.push({
              branchMenuItemId: line.branchMenuItemId,
              lineOrder: lineOrderById.get(line.branchMenuItemId) ?? 0,
              remaining,
            });
            currentRemainingTotal += remaining;
          }
        }

        if (currentRemainingTotal <= 0n) {
          continue;
        }

        let rawOrderDiscount = this.computeOrderCandidateDiscount(
          instruction,
          currentRemainingTotal,
          roundingMode,
        );

        if (instruction.maxDiscountAmountInToman !== null) {
          const cap = BigInt(instruction.maxDiscountAmountInToman);
          if (cap < rawOrderDiscount) {
            rawOrderDiscount = cap;
          }
        }

        const actualOrderDiscount =
          rawOrderDiscount > currentRemainingTotal
            ? currentRemainingTotal
            : rawOrderDiscount;

        if (actualOrderDiscount <= 0n) {
          continue;
        }

        const allocatedMap = DiscountAllocationPolicy.allocateProportionally(
          actualOrderDiscount,
          remainingLines.map((entry) => ({
            key: entry.branchMenuItemId,
            weight: entry.remaining,
            tieBreakOrder: entry.lineOrder,
          })),
        );

        const lineAllocations: PromotionLineAllocationSnapshot[] = [];
        for (const entry of remainingLines) {
          const allocated = allocatedMap.get(entry.branchMenuItemId) ?? 0n;
          if (allocated <= 0n) {
            continue;
          }
          remainingById.set(
            entry.branchMenuItemId,
            entry.remaining - allocated,
          );
          orderDiscountAccum.set(
            entry.branchMenuItemId,
            (orderDiscountAccum.get(entry.branchMenuItemId) ?? 0n) + allocated,
          );
          lineAllocations.push(
            PromotionLineAllocationSnapshot.create({
              branchMenuItemId: entry.branchMenuItemId,
              allocatedDiscount: Money.fromBigIntToman(
                allocated,
                'orderPromotionAllocation',
              ),
            }),
          );
        }

        totalOrderDiscountBigInt += actualOrderDiscount;
        appliedPromotions.push(
          this.buildSnapshot(instruction, actualOrderDiscount, lineAllocations),
        );
        continue;
      }

      const eligibleIdSet = new Set(instruction.eligibleBranchMenuItemIds);

      if (
        instruction.effectType === 'FIXED_AMOUNT' &&
        instruction.applicationBasis === 'ONCE_PER_ORDER'
      ) {
        if (
          instruction.fixedAmountInToman === null ||
          !Number.isSafeInteger(instruction.fixedAmountInToman) ||
          instruction.fixedAmountInToman <= 0
        ) {
          throw new InvalidPricingDataError(
            PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
            `Invalid fixedAmountInToman on promotion "${instruction.promotionId}".`,
          );
        }

        const qualifyingLines: Array<{
          readonly branchMenuItemId: string;
          readonly lineOrder: number;
          readonly remaining: bigint;
        }> = [];
        let qualifyingTotal = 0n;

        for (const line of baseLines) {
          if (
            !line.includedInSubtotal ||
            !eligibleIdSet.has(line.branchMenuItemId)
          ) {
            continue;
          }
          const remaining = remainingById.get(line.branchMenuItemId) ?? 0n;
          if (remaining > 0n) {
            qualifyingLines.push({
              branchMenuItemId: line.branchMenuItemId,
              lineOrder: lineOrderById.get(line.branchMenuItemId) ?? 0,
              remaining,
            });
            qualifyingTotal += remaining;
          }
        }

        if (qualifyingTotal <= 0n) {
          continue;
        }

        let rawAmount = BigInt(instruction.fixedAmountInToman);
        if (instruction.maxDiscountAmountInToman !== null) {
          const cap = BigInt(instruction.maxDiscountAmountInToman);
          if (cap < rawAmount) {
            rawAmount = cap;
          }
        }
        const actualAmount =
          rawAmount > qualifyingTotal ? qualifyingTotal : rawAmount;
        if (actualAmount <= 0n) {
          continue;
        }

        const allocatedMap = DiscountAllocationPolicy.allocateProportionally(
          actualAmount,
          qualifyingLines.map((entry) => ({
            key: entry.branchMenuItemId,
            weight: entry.remaining,
            tieBreakOrder: entry.lineOrder,
          })),
        );

        const lineAllocations: PromotionLineAllocationSnapshot[] = [];
        for (const entry of qualifyingLines) {
          const allocated = allocatedMap.get(entry.branchMenuItemId) ?? 0n;
          if (allocated <= 0n) {
            continue;
          }
          remainingById.set(
            entry.branchMenuItemId,
            entry.remaining - allocated,
          );
          lineDiscountAccum.set(
            entry.branchMenuItemId,
            (lineDiscountAccum.get(entry.branchMenuItemId) ?? 0n) + allocated,
          );
          lineAllocations.push(
            PromotionLineAllocationSnapshot.create({
              branchMenuItemId: entry.branchMenuItemId,
              allocatedDiscount: Money.fromBigIntToman(
                allocated,
                'scopedFixedPromotionAllocation',
              ),
            }),
          );
        }

        totalLineDiscountBigInt += actualAmount;
        appliedPromotions.push(
          this.buildSnapshot(instruction, actualAmount, lineAllocations),
        );
        continue;
      }

      const rawPerLine: Array<{
        readonly branchMenuItemId: string;
        readonly lineOrder: number;
        readonly rawDiscount: bigint;
      }> = [];

      let totalRaw = 0n;

      for (const line of baseLines) {
        if (
          !line.includedInSubtotal ||
          !eligibleIdSet.has(line.branchMenuItemId)
        ) {
          continue;
        }

        const remaining = remainingById.get(line.branchMenuItemId) ?? 0n;
        if (remaining <= 0n) {
          continue;
        }

        const lineOrder = lineOrderById.get(line.branchMenuItemId) ?? 0;
        const quantity = quantityById.get(line.branchMenuItemId) ?? 1;
        const rawCandidate = this.computeLineCandidateDiscount(
          instruction,
          remaining,
          quantity,
          roundingMode,
        );

        const clampedLineRaw =
          rawCandidate > remaining ? remaining : rawCandidate;
        if (clampedLineRaw > 0n) {
          rawPerLine.push({
            branchMenuItemId: line.branchMenuItemId,
            lineOrder,
            rawDiscount: clampedLineRaw,
          });
          totalRaw += clampedLineRaw;
        }
      }

      if (totalRaw === 0n) {
        continue;
      }

      let allocatedMap: ReadonlyMap<string, bigint>;
      let promoTotal = totalRaw;
      if (instruction.maxDiscountAmountInToman !== null) {
        const cap = BigInt(instruction.maxDiscountAmountInToman);
        if (cap <= 0n) {
          continue;
        }
        if (cap < totalRaw) {
          promoTotal = cap;
          allocatedMap = DiscountAllocationPolicy.allocateProportionally(
            cap,
            rawPerLine.map((entry) => ({
              key: entry.branchMenuItemId,
              weight: entry.rawDiscount,
              tieBreakOrder: entry.lineOrder,
            })),
          );
        } else {
          allocatedMap = new Map(
            rawPerLine.map((entry) => [
              entry.branchMenuItemId,
              entry.rawDiscount,
            ]),
          );
        }
      } else {
        allocatedMap = new Map(
          rawPerLine.map((entry) => [entry.branchMenuItemId, entry.rawDiscount]),
        );
      }

      const lineAllocations: PromotionLineAllocationSnapshot[] = [];
      let verifiedSum = 0n;

      for (const entry of rawPerLine) {
        const allocated = allocatedMap.get(entry.branchMenuItemId) ?? 0n;
        if (allocated <= 0n) {
          continue;
        }

        const prevRemaining = remainingById.get(entry.branchMenuItemId) ?? 0n;
        remainingById.set(entry.branchMenuItemId, prevRemaining - allocated);
        lineDiscountAccum.set(
          entry.branchMenuItemId,
          (lineDiscountAccum.get(entry.branchMenuItemId) ?? 0n) + allocated,
        );
        verifiedSum += allocated;

        lineAllocations.push(
          PromotionLineAllocationSnapshot.create({
            branchMenuItemId: entry.branchMenuItemId,
            allocatedDiscount: Money.fromBigIntToman(
              allocated,
              'linePromotionAllocation',
            ),
          }),
        );
      }

      if (verifiedSum > 0n) {
        totalLineDiscountBigInt += promoTotal;
        appliedPromotions.push(
          this.buildSnapshot(instruction, promoTotal, lineAllocations),
        );
      }
    }

    const finalLines = baseLines.map((line) => {
      if (!line.includedInSubtotal || line.lineTotal === null) {
        return line;
      }

      const lineDisc = lineDiscountAccum.get(line.branchMenuItemId) ?? 0n;
      const orderDisc = orderDiscountAccum.get(line.branchMenuItemId) ?? 0n;
      const totalDisc = lineDisc + orderDisc;
      const netTotal = BigInt(line.lineTotal.amountInToman) - totalDisc;

      return PricedLineItem.create({
        branchMenuItemId: line.branchMenuItemId,
        menuItemId: line.menuItemId,
        quantity: line.quantity,
        resolvedPrice: line.resolvedPrice,
        lineTotal: line.lineTotal,
        lineDiscountTotal: Money.fromBigIntToman(
          lineDisc,
          'lineDiscountTotal',
        ),
        orderDiscountAllocated: Money.fromBigIntToman(
          orderDisc,
          'orderDiscountAllocated',
        ),
        totalDiscount: Money.fromBigIntToman(totalDisc, 'totalDiscount'),
        discountedLineTotal: Money.fromBigIntToman(
          netTotal,
          'discountedLineTotal',
        ),
        isOrderable: line.isOrderable,
        includedInSubtotal: line.includedInSubtotal,
        unavailableReason: line.unavailableReason,
      });
    });

    const lineDiscountsTotal = Money.fromBigIntToman(
      totalLineDiscountBigInt,
      'lineDiscountsTotal',
    );
    const orderDiscountsTotal = Money.fromBigIntToman(
      totalOrderDiscountBigInt,
      'orderDiscountsTotal',
    );
    const discountsTotal = lineDiscountsTotal.add(orderDiscountsTotal);

    const itemsSubtotalBigInt = baseLines.reduce(
      (sum, line) =>
        line.includedInSubtotal && line.lineTotal !== null
          ? sum + BigInt(line.lineTotal.amountInToman)
          : sum,
      0n,
    );
    const discountedItemsSubtotal = Money.fromBigIntToman(
      itemsSubtotalBigInt - totalLineDiscountBigInt - totalOrderDiscountBigInt,
      'discountedItemsSubtotal',
    );

    return {
      finalLines,
      lineDiscountsTotal,
      orderDiscountsTotal,
      discountsTotal,
      discountedItemsSubtotal,
      appliedPromotions,
    };
  }

  private resolveBaseLines(input: {
    readonly organizationId: string | null;
    readonly branchId: string;
    readonly allowNonOrderableItems: boolean;
    readonly lines: readonly CalculatePriceQuoteLineInput[];
  }): ResolvedBaseLinesResult {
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

      if (offering.branchId !== input.branchId) {
        throw new PricingBranchMismatchError(input.branchId, offering.branchId);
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

    const itemsSubtotal = Money.sum(subtotalParts, PRICING_CURRENCY.TOMAN);
    return {
      resolvedOrganizationId,
      pricedLines,
      itemsSubtotal,
      orderableItemsCount,
      unavailableItemsCount,
      totalQuantity,
    };
  }

  private computeLineCandidateDiscount(
    instruction: PricingDiscountInstructionInput,
    remainingBalance: bigint,
    quantity: number,
    roundingMode: RoundingMode,
  ): bigint {
    if (instruction.effectType === 'PERCENTAGE') {
      if (
        instruction.percentageBps === null ||
        !Number.isSafeInteger(instruction.percentageBps) ||
        instruction.percentageBps < 1 ||
        instruction.percentageBps > 10_000
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          `Invalid percentageBps on promotion "${instruction.promotionId}".`,
        );
      }
      const rounded = RoundingPolicy.roundNonNegativeDivision(
        remainingBalance * BigInt(instruction.percentageBps),
        10_000n,
        roundingMode,
      );
      return BigInt(rounded.amountInToman);
    }

    if (
      instruction.fixedAmountInToman === null ||
      !Number.isSafeInteger(instruction.fixedAmountInToman) ||
      instruction.fixedAmountInToman <= 0
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        `Invalid fixedAmountInToman on promotion "${instruction.promotionId}".`,
      );
    }

    const fixed = BigInt(instruction.fixedAmountInToman);
    if (instruction.applicationBasis === 'PER_ELIGIBLE_UNIT') {
      return fixed * BigInt(quantity);
    }
    if (instruction.applicationBasis === 'ONCE_PER_ELIGIBLE_LINE') {
      return fixed;
    }

    throw new InvalidPricingDataError(
      PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
      `Unsupported line-level applicationBasis "${String(instruction.applicationBasis)}" on promotion "${instruction.promotionId}".`,
    );
  }

  private computeOrderCandidateDiscount(
    instruction: PricingDiscountInstructionInput,
    remainingSubtotal: bigint,
    roundingMode: RoundingMode,
  ): bigint {
    if (instruction.effectType === 'PERCENTAGE') {
      if (
        instruction.percentageBps === null ||
        !Number.isSafeInteger(instruction.percentageBps) ||
        instruction.percentageBps < 1 ||
        instruction.percentageBps > 10_000
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          `Invalid percentageBps on promotion "${instruction.promotionId}".`,
        );
      }
      const rounded = RoundingPolicy.roundNonNegativeDivision(
        remainingSubtotal * BigInt(instruction.percentageBps),
        10_000n,
        roundingMode,
      );
      return BigInt(rounded.amountInToman);
    }

    if (
      instruction.fixedAmountInToman === null ||
      !Number.isSafeInteger(instruction.fixedAmountInToman) ||
      instruction.fixedAmountInToman <= 0 ||
      instruction.applicationBasis !== 'ONCE_PER_ORDER'
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        `Invalid fixed-amount order discount configuration on promotion "${instruction.promotionId}".`,
      );
    }

    return BigInt(instruction.fixedAmountInToman);
  }

  private buildSnapshot(
    instruction: PricingDiscountInstructionInput,
    discountAmountBigInt: bigint,
    lineAllocations: readonly PromotionLineAllocationSnapshot[],
  ): AppliedPromotionSnapshot {
    return AppliedPromotionSnapshot.create({
      promotionId: instruction.promotionId,
      promotionName: instruction.promotionName,
      promotionVersion: instruction.promotionVersion ?? 1,
      campaignId: instruction.campaignId,
      campaignName: instruction.campaignName,
      activationSource: instruction.activationSource,
      couponId: instruction.couponId,
      couponCode: instruction.couponCode,
      targetType: instruction.targetType,
      effectType: instruction.effectType,
      percentageBps: instruction.percentageBps,
      fixedAmountInToman: instruction.fixedAmountInToman,
      applicationBasis: instruction.applicationBasis,
      maxDiscountAmountInToman: instruction.maxDiscountAmountInToman,
      priority: instruction.priority,
      stackingMode: instruction.stackingMode,
      exclusivityGroup: instruction.exclusivityGroup,
      discountAmount: Money.fromBigIntToman(
        discountAmountBigInt,
        'promotionDiscountAmount',
      ),
      lineAllocations,
    });
  }
}
