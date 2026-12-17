import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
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
import { TaxRate } from '../value-objects/tax-rate.vo.js';
import { TaxSummary } from '../value-objects/tax-summary.vo.js';

export interface PriceQuoteProps {
  readonly id: UniqueId;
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
  readonly lines: readonly PricedLineItem[];
  readonly breakdown: PriceBreakdown;
  readonly status: PriceQuoteStatus;
  readonly createdAt: Date;
}

export interface CreatePriceQuoteInput {
  readonly id?: string;
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly isPolicyConfigured: boolean;
  readonly purpose: QuotePurpose;
  readonly fulfillmentType: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly cartId?: string | null;
  readonly usageReservationKey?: string | null;
  readonly idempotencyKey?: string | null;
  readonly requestFingerprint?: string | null;
  readonly lines: readonly PricedLineItem[];
  readonly breakdown: PriceBreakdown;
  readonly status: PriceQuoteStatus;
  readonly createdAt?: Date;
}

export interface ReconstitutePriceQuoteInput {
  readonly id: string;
  readonly organizationId: string | null;
  readonly branchId: string | null;
  readonly isPolicyConfigured: boolean;
  readonly purpose: QuotePurpose;
  readonly fulfillmentType: FulfillmentType;
  readonly requestedByUserId: string | null;
  readonly cartId: string | null;
  readonly usageReservationKey?: string | null;
  readonly idempotencyKey?: string | null;
  readonly requestFingerprint?: string | null;
  readonly lines: readonly PricedLineItem[];
  readonly breakdown: PriceBreakdown;
  readonly status: PriceQuoteStatus;
  readonly createdAt: Date;
}

export class PriceQuote extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string | null;
  private readonly _branchId: string | null;
  private readonly _isPolicyConfigured: boolean;
  private readonly _purpose: QuotePurpose;
  private readonly _fulfillmentType: FulfillmentType;
  private readonly _requestedByUserId: string | null;
  private readonly _cartId: string | null;
  private readonly _usageReservationKey: string | null;
  private readonly _idempotencyKey: string | null;
  private readonly _requestFingerprint: string | null;
  private readonly _lines: readonly PricedLineItem[];
  private readonly _breakdown: PriceBreakdown;
  private readonly _status: PriceQuoteStatus;
  private readonly _createdAt: Date;

  private constructor(props: PriceQuoteProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._isPolicyConfigured = props.isPolicyConfigured;
    this._purpose = props.purpose;
    this._fulfillmentType = props.fulfillmentType;
    this._requestedByUserId = props.requestedByUserId;
    this._cartId = props.cartId;
    this._usageReservationKey = props.usageReservationKey;
    this._idempotencyKey = props.idempotencyKey;
    this._requestFingerprint = props.requestFingerprint;
    this._lines = Object.freeze([...props.lines]);
    this._breakdown = props.breakdown;
    this._status = props.status;
    this._createdAt = new Date(props.createdAt);
  }

  static empty(now: Date = new Date()): PriceQuote {
    const zero = Money.zero(PRICING_CURRENCY.TOMAN);
    const taxSummary = TaxSummary.create({
      taxRate: TaxRate.zero(),
      basis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      taxableAmount: zero,
      taxAmount: zero,
    });

    const breakdown = PriceBreakdown.create({
      currency: PRICING_CURRENCY.TOMAN,
      itemsSubtotal: zero,
      charges: [],
      chargesTotal: zero,
      taxSummary,
      finalTotal: zero,
      orderableItemsCount: 0,
      unavailableItemsCount: 0,
      totalQuantity: 0,
    });

    return this.create({
      organizationId: null,
      branchId: null,
      isPolicyConfigured: false,
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType: FULFILLMENT_TYPE.UNSPECIFIED,
      lines: [],
      breakdown,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      createdAt: now,
    });
  }

  static create(input: CreatePriceQuoteInput): PriceQuote {
    const id = input.id?.trim();
    if (input.id !== undefined && !id) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.ID_REQUIRED,
        'Price quote ID cannot be empty.',
      );
    }

    const props: PriceQuoteProps = {
      id: new UniqueId(id),
      organizationId: this.normalizeOptionalText(input.organizationId),
      branchId: this.normalizeOptionalText(input.branchId),
      isPolicyConfigured: input.isPolicyConfigured,
      purpose: input.purpose,
      fulfillmentType: input.fulfillmentType,
      requestedByUserId: this.normalizeOptionalText(input.requestedByUserId),
      cartId: this.normalizeOptionalText(input.cartId),
      usageReservationKey: this.normalizeOptionalText(
        input.usageReservationKey,
      ),
      idempotencyKey: this.normalizeOptionalText(input.idempotencyKey),
      requestFingerprint: this.normalizeOptionalText(input.requestFingerprint),
      lines: input.lines,
      breakdown: input.breakdown,
      status: input.status,
      createdAt: input.createdAt ? new Date(input.createdAt) : new Date(),
    };

    this.validate(props);

    return new PriceQuote(props);
  }

  static reconstitute(input: ReconstitutePriceQuoteInput): PriceQuote {
    const id = input.id?.trim();
    if (!id) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.ID_REQUIRED,
        'Price quote ID is required.',
      );
    }

    const props: PriceQuoteProps = {
      id: new UniqueId(id),
      organizationId: this.normalizeOptionalText(input.organizationId),
      branchId: this.normalizeOptionalText(input.branchId),
      isPolicyConfigured: input.isPolicyConfigured,
      purpose: input.purpose,
      fulfillmentType: input.fulfillmentType,
      requestedByUserId: this.normalizeOptionalText(input.requestedByUserId),
      cartId: this.normalizeOptionalText(input.cartId),
      usageReservationKey: this.normalizeOptionalText(
        input.usageReservationKey,
      ),
      idempotencyKey: this.normalizeOptionalText(input.idempotencyKey),
      requestFingerprint: this.normalizeOptionalText(input.requestFingerprint),
      lines: input.lines,
      breakdown: input.breakdown,
      status: input.status,
      createdAt: input.createdAt,
    };

    this.validate(props);

    return new PriceQuote(props);
  }

  private static normalizeOptionalText(value?: string | null): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private static validate(props: PriceQuoteProps): void {
    if (!Object.values(QUOTE_PURPOSE).includes(props.purpose)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUOTE_PURPOSE_INVALID,
        `Unsupported quote purpose "${String(props.purpose)}".`,
      );
    }

    if (!Object.values(FULFILLMENT_TYPE).includes(props.fulfillmentType)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.FULFILLMENT_TYPE_INVALID,
        `Unsupported fulfillment type "${String(props.fulfillmentType)}".`,
      );
    }

    if (!Object.values(PRICE_QUOTE_STATUS).includes(props.status)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUOTE_STATUS_INVALID,
        `Unsupported quote status "${String(props.status)}".`,
      );
    }

    if (!Array.isArray(props.lines)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.LINE_ITEMS_INVALID,
        'Price quote lines must be an array.',
      );
    }

    if (!(props.breakdown instanceof PriceBreakdown)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Price quote requires a valid PriceBreakdown.',
      );
    }

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime())
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TIMESTAMPS_INVALID,
        'Price quote createdAt timestamp is invalid.',
      );
    }

    if (typeof props.isPolicyConfigured !== 'boolean') {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.POLICY_NOT_CONFIGURED,
        'Price quote isPolicyConfigured must be a boolean.',
      );
    }

    if (props.status === PRICE_QUOTE_STATUS.ISSUED && !props.isPolicyConfigured) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.POLICY_NOT_CONFIGURED,
        'An issued price quote requires a configured branch pricing policy.',
      );
    }

    if (props.lines.length > 0 && props.branchId === null) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BRANCH_ID_REQUIRED,
        'A non-empty price quote must belong to a branch.',
      );
    }

    if (props.status === PRICE_QUOTE_STATUS.ISSUED && props.branchId === null) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BRANCH_ID_REQUIRED,
        'An issued price quote requires a branch ID.',
      );
    }

    if (
      props.purpose === QUOTE_PURPOSE.ORDER_CHECKOUT &&
      props.breakdown.orderableItemsCount === 0
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.EMPTY_ORDER_QUOTE,
        'An order checkout price quote must contain at least one orderable item.',
      );
    }

    if (
      (props.idempotencyKey === null) !==
      (props.requestFingerprint === null)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.IDEMPOTENCY_INVALID,
        'Price quote idempotencyKey and requestFingerprint must both be present or both null.',
      );
    }

    if (
      props.status === PRICE_QUOTE_STATUS.ISSUED &&
      props.purpose === QUOTE_PURPOSE.ORDER_CHECKOUT &&
      props.breakdown.appliedPromotions.length > 0 &&
      props.usageReservationKey === null
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.USAGE_RESERVATION_REQUIRED,
        'An issued ORDER_CHECKOUT price quote with applied promotions requires a server-controlled usageReservationKey.',
      );
    }

    if (
      props.status === PRICE_QUOTE_STATUS.ISSUED &&
      props.purpose === QUOTE_PURPOSE.MANUAL_QUOTE &&
      props.breakdown.appliedPromotions.length > 0
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MANUAL_QUOTE_PROMOTIONS_FORBIDDEN,
        'Persisted MANUAL_QUOTE snapshots cannot apply promotions or coupons without an order reservation.',
      );
    }

    const seenOfferingIds = new Set<string>();
    const subtotalComponents: Money[] = [];
    const lineDiscountComponents: Money[] = [];
    const orderDiscountComponents: Money[] = [];
    const includedLineIds = new Set<string>();
    let expectedOrderableCount = 0;
    let expectedUnavailableCount = 0;
    let expectedTotalQuantity = 0;

    for (const line of props.lines) {
      if (!(line instanceof PricedLineItem)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.LINE_ITEMS_INVALID,
          'All quote lines must be PricedLineItem instances.',
        );
      }

      if (seenOfferingIds.has(line.branchMenuItemId)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_LINE_ITEM,
          `Duplicate branchMenuItemId "${line.branchMenuItemId}" in price quote.`,
        );
      }

      seenOfferingIds.add(line.branchMenuItemId);
      expectedTotalQuantity += line.quantity.value;

      if (line.isOrderable) {
        expectedOrderableCount += 1;
      } else {
        expectedUnavailableCount += 1;
      }

      if (line.includedInSubtotal && line.lineTotal !== null) {
        includedLineIds.add(line.branchMenuItemId);
        subtotalComponents.push(line.lineTotal);
        if (line.lineDiscountTotal) {
          lineDiscountComponents.push(line.lineDiscountTotal);
        }
        if (line.orderDiscountAllocated) {
          orderDiscountComponents.push(line.orderDiscountAllocated);
        }
      }
    }

    const expectedSubtotal = Money.sum(
      subtotalComponents,
      props.breakdown.currency,
    );

    if (!props.breakdown.itemsSubtotal.equals(expectedSubtotal)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Quote breakdown itemsSubtotal does not equal sum of included line totals.',
      );
    }

    const expectedLineDiscountsTotal = Money.sum(
      lineDiscountComponents,
      props.breakdown.currency,
    );
    const expectedOrderDiscountsTotal = Money.sum(
      orderDiscountComponents,
      props.breakdown.currency,
    );
    if (
      !props.breakdown.lineDiscountsTotal.equals(expectedLineDiscountsTotal) ||
      !props.breakdown.orderDiscountsTotal.equals(expectedOrderDiscountsTotal)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Quote breakdown discount totals do not equal sum of included line discounts.',
      );
    }

    const lineAllocationTotals = new Map<
      string,
      { lineDiscount: bigint; orderDiscount: bigint }
    >();
    for (const promo of props.breakdown.appliedPromotions) {
      for (const allocation of promo.lineAllocations) {
        if (!includedLineIds.has(allocation.branchMenuItemId)) {
          throw new InvalidPricingDataError(
            PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
            `Promotion allocation references non-included line "${allocation.branchMenuItemId}".`,
          );
        }
        const current = lineAllocationTotals.get(
          allocation.branchMenuItemId,
        ) ?? {
          lineDiscount: 0n,
          orderDiscount: 0n,
        };
        const amount = BigInt(allocation.allocatedDiscount.amountInToman);
        if (promo.targetType === 'ORDER') {
          current.orderDiscount += amount;
        } else {
          current.lineDiscount += amount;
        }
        lineAllocationTotals.set(allocation.branchMenuItemId, current);
      }
    }

    for (const line of props.lines) {
      if (!line.includedInSubtotal) {
        continue;
      }
      const allocated = lineAllocationTotals.get(line.branchMenuItemId) ?? {
        lineDiscount: 0n,
        orderDiscount: 0n,
      };
      if (
        BigInt(line.lineDiscountTotal?.amountInToman ?? 0) !==
          allocated.lineDiscount ||
        BigInt(line.orderDiscountAllocated?.amountInToman ?? 0) !==
          allocated.orderDiscount
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          `Line "${line.branchMenuItemId}" discount totals do not reconcile with promotion allocations.`,
        );
      }
    }

    if (
      props.breakdown.orderableItemsCount !== expectedOrderableCount ||
      props.breakdown.unavailableItemsCount !== expectedUnavailableCount ||
      props.breakdown.totalQuantity !== expectedTotalQuantity
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Quote breakdown counts do not match quote lines.',
      );
    }
  }

  get id(): string {
    return this._id.getValue();
  }

  get organizationId(): string | null {
    return this._organizationId;
  }

  get branchId(): string | null {
    return this._branchId;
  }

  get isPolicyConfigured(): boolean {
    return this._isPolicyConfigured;
  }

  get purpose(): QuotePurpose {
    return this._purpose;
  }

  get fulfillmentType(): FulfillmentType {
    return this._fulfillmentType;
  }

  get requestedByUserId(): string | null {
    return this._requestedByUserId;
  }

  get cartId(): string | null {
    return this._cartId;
  }

  get usageReservationKey(): string | null {
    return this._usageReservationKey;
  }

  get idempotencyKey(): string | null {
    return this._idempotencyKey;
  }

  get requestFingerprint(): string | null {
    return this._requestFingerprint;
  }

  get lines(): readonly PricedLineItem[] {
    return this._lines;
  }

  get breakdown(): PriceBreakdown {
    return this._breakdown;
  }

  get status(): PriceQuoteStatus {
    return this._status;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }
}
