import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { OrderCancellationNotAllowedError } from '../errors/order-cancellation-not-allowed.error.js';
import { OrderCustomerMismatchError } from '../errors/order-customer-mismatch.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import { OrderStatusTransitionNotAllowedError } from '../errors/order-status-transition-not-allowed.error.js';
import type { OrderDomainEvent } from '../events/order-domain-events.js';
import {
  ORDER_CANCELLATION_CATEGORY,
  STAFF_ORDER_CANCELLATION_CATEGORIES,
  type StaffOrderCancellationCategory,
} from '../types/order-cancellation-category.type.js';
import { ORDER_LIFECYCLE_ACTOR_TYPE } from '../types/order-lifecycle-actor-type.type.js';
import {
  ORDER_PROMOTION_RESERVATION_STATUS,
  type OrderPromotionReservationStatus,
} from '../types/order-promotion-reservation-status.type.js';
import {
  ORDER_PAYMENT_STATUS,
  type OrderPaymentStatus,
} from '../types/order-payment-status.type.js';
import { ORDER_STATUS, type OrderStatus } from '../types/order-status.type.js';
import { OrderBranchSnapshot } from '../value-objects/order-branch-snapshot.vo.js';
import { OrderCancellationDetails } from '../value-objects/order-cancellation-details.vo.js';
import { OrderFulfillmentDetails } from '../value-objects/order-fulfillment-details.vo.js';
import { OrderMoney } from '../value-objects/order-money.vo.js';
import { OrderNumber } from '../value-objects/order-number.vo.js';
import { OrderPricingBreakdown } from '../value-objects/order-pricing-breakdown.vo.js';
import { OrderStatusHistoryEntry } from '../value-objects/order-status-history-entry.vo.js';
import {
  assertValidOrderTimestamp,
  normalizeOptionalOrderText,
  normalizeRequiredOrderText,
} from '../value-objects/order-validation.helper.js';
import { OrderItem } from './order-item.entity.js';

export interface CreateOrderInput {
  readonly id?: UniqueId;
  readonly orderNumber?: OrderNumber;
  readonly branchSnapshot: OrderBranchSnapshot;
  readonly customerId: string;
  readonly placedByUserId: string;
  readonly sourceCartId?: string | null;
  readonly fulfillment: OrderFulfillmentDetails;
  readonly items: readonly OrderItem[];
  readonly pricingSnapshot: OrderPricingBreakdown;
  readonly promotionReservationKey?: string | null;
  readonly idempotencyKey?: string | null;
  readonly requestFingerprint?: string | null;
  readonly now?: Date;
}

export interface ReconstituteOrderInput {
  readonly id: UniqueId;
  readonly orderNumber: OrderNumber;
  readonly branchSnapshot: OrderBranchSnapshot;
  readonly customerId: string;
  readonly placedByUserId: string;
  readonly sourceCartId: string | null;
  readonly status: OrderStatus;
  readonly paymentStatus?: OrderPaymentStatus;
  readonly paidAt?: Date | null;
  readonly fulfillment: OrderFulfillmentDetails;
  readonly items: readonly OrderItem[];
  readonly pricingSnapshot: OrderPricingBreakdown;
  readonly promotionReservationKey: string | null;
  readonly promotionReservationStatus: OrderPromotionReservationStatus;
  readonly idempotencyKey: string | null;
  readonly requestFingerprint: string | null;
  readonly cancellation: OrderCancellationDetails | null;
  readonly statusHistory: readonly OrderStatusHistoryEntry[];
  readonly placedAt: Date;
  readonly confirmedAt: Date | null;
  readonly preparingStartedAt: Date | null;
  readonly readyAt: Date | null;
  readonly completedAt: Date | null;
  readonly cancelledAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly version: number;
}

const STAFF_CANCELLABLE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.READY,
]);

export class Order extends Entity<UniqueId> {
  private readonly _orderNumber: OrderNumber;
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _branchSnapshot: OrderBranchSnapshot;
  private readonly _customerId: string;
  private readonly _placedByUserId: string;
  private readonly _sourceCartId: string | null;
  private _status: OrderStatus;
  private readonly _paymentStatus: OrderPaymentStatus;
  private readonly _paidAt: Date | null;
  private readonly _fulfillment: OrderFulfillmentDetails;
  private readonly _items: readonly OrderItem[];
  private readonly _pricingSnapshot: OrderPricingBreakdown;
  private readonly _promotionReservationKey: string | null;
  private _promotionReservationStatus: OrderPromotionReservationStatus;
  private readonly _idempotencyKey: string | null;
  private readonly _requestFingerprint: string | null;
  private _cancellation: OrderCancellationDetails | null;
  private readonly _statusHistory: OrderStatusHistoryEntry[];
  private readonly _placedAt: Date;
  private _confirmedAt: Date | null;
  private _preparingStartedAt: Date | null;
  private _readyAt: Date | null;
  private _completedAt: Date | null;
  private _cancelledAt: Date | null;
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private readonly _version: number;
  private readonly _domainEvents: OrderDomainEvent[] = [];

  private constructor(props: ReconstituteOrderInput) {
    super(props.id);
    this._orderNumber = props.orderNumber;
    this._organizationId = props.branchSnapshot.organizationId;
    this._branchId = props.branchSnapshot.branchId;
    this._branchSnapshot = props.branchSnapshot;
    this._customerId = props.customerId;
    this._placedByUserId = props.placedByUserId;
    this._sourceCartId = props.sourceCartId;
    this._status = props.status;
    this._paymentStatus = props.paymentStatus ?? ORDER_PAYMENT_STATUS.UNPAID;
    this._paidAt = props.paidAt ?? null;
    this._fulfillment = props.fulfillment;
    this._items = props.items;
    this._pricingSnapshot = props.pricingSnapshot;
    this._promotionReservationKey = props.promotionReservationKey;
    this._promotionReservationStatus = props.promotionReservationStatus;
    this._idempotencyKey = props.idempotencyKey;
    this._requestFingerprint = props.requestFingerprint;
    this._cancellation = props.cancellation;
    this._statusHistory = [...props.statusHistory];
    this._placedAt = props.placedAt;
    this._confirmedAt = props.confirmedAt;
    this._preparingStartedAt = props.preparingStartedAt;
    this._readyAt = props.readyAt;
    this._completedAt = props.completedAt;
    this._cancelledAt = props.cancelledAt;
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
    this._version = props.version;
  }

  static create(input: CreateOrderInput): Order {
    const id = input.id ?? new UniqueId();
    const now = assertValidOrderTimestamp(input.now ?? new Date(), 'now');
    const orderNumber = input.orderNumber ?? OrderNumber.generate(now);
    const placedByUserId = normalizeRequiredOrderText(
      input.placedByUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'placedByUserId',
    );
    const promotionReservationKey = normalizeOptionalOrderText(
      input.promotionReservationKey,
      'promotionReservationKey',
      255,
    );
    const initialReservationStatus =
      promotionReservationKey !== null
        ? ORDER_PROMOTION_RESERVATION_STATUS.RESERVED
        : ORDER_PROMOTION_RESERVATION_STATUS.NONE;

    const initialHistoryEntry = OrderStatusHistoryEntry.create({
      fromStatus: null,
      toStatus: ORDER_STATUS.PENDING,
      changedByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.CUSTOMER,
      changedByUserId: placedByUserId,
      reason: null,
      occurredAt: now,
    });

    const validated = Order.validateAndNormalizeProps({
      id,
      orderNumber,
      branchSnapshot: input.branchSnapshot,
      customerId: input.customerId,
      placedByUserId,
      sourceCartId: input.sourceCartId ?? null,
      status: ORDER_STATUS.PENDING,
      fulfillment: input.fulfillment,
      items: input.items,
      pricingSnapshot: input.pricingSnapshot,
      promotionReservationKey,
      promotionReservationStatus: initialReservationStatus,
      idempotencyKey: input.idempotencyKey ?? null,
      requestFingerprint: input.requestFingerprint ?? null,
      cancellation: null,
      statusHistory: [initialHistoryEntry],
      placedAt: now,
      confirmedAt: null,
      preparingStartedAt: null,
      readyAt: null,
      completedAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
      version: 1,
    });

    const order = new Order(validated);
    order._domainEvents.push({
      eventType: 'order.placed',
      occurredAt: now,
      orderId: order.id,
      orderNumber: order._orderNumber.value,
      organizationId: order._organizationId,
      branchId: order._branchId,
      customerId: order._customerId,
      fulfillmentType: order._fulfillment.type,
      finalTotalInToman: order._pricingSnapshot.finalTotal.amountInToman,
      itemsCount: order._items.length,
      sourceCartId: order._sourceCartId,
      pricingQuoteId: order._pricingSnapshot.pricingQuoteId,
      promotionReservationKey: order._promotionReservationKey,
    });

    return order;
  }

  static reconstitute(input: ReconstituteOrderInput): Order {
    const validated = Order.validateAndNormalizeProps(input);
    return new Order(validated);
  }

  confirm(input: {
    readonly confirmedByUserId: string;
    readonly now?: Date;
  }): void {
    if (this._status !== ORDER_STATUS.PENDING) {
      throw new OrderStatusTransitionNotAllowedError(
        this._status,
        ORDER_STATUS.CONFIRMED,
      );
    }

    if (
      this._promotionReservationStatus ===
      ORDER_PROMOTION_RESERVATION_STATUS.RELEASED
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
        'Cannot confirm an order whose promotion reservation was already released.',
      );
    }

    const actorUserId = normalizeRequiredOrderText(
      input.confirmedByUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'confirmedByUserId',
    );
    const now = this.resolveTransitionTimestamp(input.now);

    if (
      this._promotionReservationStatus ===
      ORDER_PROMOTION_RESERVATION_STATUS.RESERVED
    ) {
      this._promotionReservationStatus =
        ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED;
    }

    this._status = ORDER_STATUS.CONFIRMED;
    this._confirmedAt = now;
    this._updatedAt = now;
    this._statusHistory.push(
      OrderStatusHistoryEntry.create({
        fromStatus: ORDER_STATUS.PENDING,
        toStatus: ORDER_STATUS.CONFIRMED,
        changedByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
        changedByUserId: actorUserId,
        reason: null,
        occurredAt: now,
      }),
    );

    this._domainEvents.push({
      eventType: 'order.confirmed',
      occurredAt: now,
      orderId: this.id,
      orderNumber: this._orderNumber.value,
      organizationId: this._organizationId,
      branchId: this._branchId,
      customerId: this._customerId,
      confirmedByUserId: actorUserId,
      promotionReservationStatus: this._promotionReservationStatus,
    });
  }

  startPreparing(input: {
    readonly startedByUserId: string;
    readonly now?: Date;
  }): void {
    if (this._status !== ORDER_STATUS.CONFIRMED) {
      throw new OrderStatusTransitionNotAllowedError(
        this._status,
        ORDER_STATUS.PREPARING,
      );
    }

    const actorUserId = normalizeRequiredOrderText(
      input.startedByUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'startedByUserId',
    );
    const now = this.resolveTransitionTimestamp(input.now);

    this._status = ORDER_STATUS.PREPARING;
    this._preparingStartedAt = now;
    this._updatedAt = now;
    this._statusHistory.push(
      OrderStatusHistoryEntry.create({
        fromStatus: ORDER_STATUS.CONFIRMED,
        toStatus: ORDER_STATUS.PREPARING,
        changedByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
        changedByUserId: actorUserId,
        reason: null,
        occurredAt: now,
      }),
    );

    this._domainEvents.push({
      eventType: 'order.preparing_started',
      occurredAt: now,
      orderId: this.id,
      orderNumber: this._orderNumber.value,
      organizationId: this._organizationId,
      branchId: this._branchId,
      customerId: this._customerId,
      startedByUserId: actorUserId,
    });
  }

  markReady(input: {
    readonly markedByUserId: string;
    readonly now?: Date;
  }): void {
    if (this._status !== ORDER_STATUS.PREPARING) {
      throw new OrderStatusTransitionNotAllowedError(
        this._status,
        ORDER_STATUS.READY,
      );
    }

    const actorUserId = normalizeRequiredOrderText(
      input.markedByUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'markedByUserId',
    );
    const now = this.resolveTransitionTimestamp(input.now);

    this._status = ORDER_STATUS.READY;
    this._readyAt = now;
    this._updatedAt = now;
    this._statusHistory.push(
      OrderStatusHistoryEntry.create({
        fromStatus: ORDER_STATUS.PREPARING,
        toStatus: ORDER_STATUS.READY,
        changedByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
        changedByUserId: actorUserId,
        reason: null,
        occurredAt: now,
      }),
    );

    this._domainEvents.push({
      eventType: 'order.ready',
      occurredAt: now,
      orderId: this.id,
      orderNumber: this._orderNumber.value,
      organizationId: this._organizationId,
      branchId: this._branchId,
      customerId: this._customerId,
      markedByUserId: actorUserId,
      fulfillmentType: this._fulfillment.type,
    });
  }

  complete(input: {
    readonly completedByUserId: string;
    readonly now?: Date;
  }): void {
    if (this._status !== ORDER_STATUS.READY) {
      throw new OrderStatusTransitionNotAllowedError(
        this._status,
        ORDER_STATUS.COMPLETED,
      );
    }

    const actorUserId = normalizeRequiredOrderText(
      input.completedByUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'completedByUserId',
    );
    const now = this.resolveTransitionTimestamp(input.now);

    this._status = ORDER_STATUS.COMPLETED;
    this._completedAt = now;
    this._updatedAt = now;
    this._statusHistory.push(
      OrderStatusHistoryEntry.create({
        fromStatus: ORDER_STATUS.READY,
        toStatus: ORDER_STATUS.COMPLETED,
        changedByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
        changedByUserId: actorUserId,
        reason: null,
        occurredAt: now,
      }),
    );

    this._domainEvents.push({
      eventType: 'order.completed',
      occurredAt: now,
      orderId: this.id,
      orderNumber: this._orderNumber.value,
      organizationId: this._organizationId,
      branchId: this._branchId,
      customerId: this._customerId,
      completedByUserId: actorUserId,
    });
  }

  assertCanCancelByCustomer(input: {
    readonly customerId: string;
    readonly reason: string;
    readonly now?: Date;
  }): OrderCancellationDetails {
    const normalizedCustomerId = normalizeRequiredOrderText(
      input.customerId,
      ORDER_ERROR_CODE.CUSTOMER_ID_REQUIRED,
      'customerId',
    );
    if (normalizedCustomerId !== this._customerId) {
      throw new OrderCustomerMismatchError(this.id, normalizedCustomerId);
    }

    if (this._status !== ORDER_STATUS.PENDING) {
      throw new OrderCancellationNotAllowedError(
        this._status,
        ORDER_LIFECYCLE_ACTOR_TYPE.CUSTOMER,
      );
    }

    const now = this.resolveTransitionTimestamp(input.now);
    return OrderCancellationDetails.create({
      cancelledByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.CUSTOMER,
      cancelledByUserId: normalizedCustomerId,
      cancellationCategory: ORDER_CANCELLATION_CATEGORY.CUSTOMER_REQUESTED,
      reason: input.reason,
      cancelledAt: now,
    });
  }

  cancelByCustomer(input: {
    readonly customerId: string;
    readonly reason: string;
    readonly now?: Date;
  }): void {
    const cancellation = this.assertCanCancelByCustomer(input);
    this.applyCancellation(ORDER_STATUS.PENDING, cancellation);
  }

  assertCanCancelByStaff(input: {
    readonly staffUserId: string;
    readonly reason: string;
    readonly category?: StaffOrderCancellationCategory;
    readonly now?: Date;
  }): OrderCancellationDetails {
    if (!STAFF_CANCELLABLE_STATUSES.has(this._status)) {
      throw new OrderCancellationNotAllowedError(
        this._status,
        ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
      );
    }

    const staffUserId = normalizeRequiredOrderText(
      input.staffUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'staffUserId',
    );
    const cancellationCategory =
      input.category ?? ORDER_CANCELLATION_CATEGORY.OPERATIONAL_FAILURE;
    if (!STAFF_ORDER_CANCELLATION_CATEGORIES.includes(cancellationCategory)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `Invalid staff cancellation category "${String(input.category)}".`,
      );
    }
    const now = this.resolveTransitionTimestamp(input.now);
    return OrderCancellationDetails.create({
      cancelledByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
      cancelledByUserId: staffUserId,
      cancellationCategory,
      reason: input.reason,
      cancelledAt: now,
    });
  }

  cancelByStaff(input: {
    readonly staffUserId: string;
    readonly reason: string;
    readonly category?: StaffOrderCancellationCategory;
    readonly now?: Date;
  }): void {
    const cancellation = this.assertCanCancelByStaff(input);
    this.applyCancellation(this._status, cancellation);
  }

  rejectByBranch(input: {
    readonly staffUserId: string;
    readonly reason: string;
    readonly now?: Date;
  }): void {
    this.cancelByStaff({
      ...input,
      category: ORDER_CANCELLATION_CATEGORY.BRANCH_REJECTED,
    });
  }

  cancelBySystem(input: {
    readonly reason: string;
    readonly now?: Date;
  }): void {
    if (this._status !== ORDER_STATUS.PENDING) {
      throw new OrderCancellationNotAllowedError(
        this._status,
        ORDER_LIFECYCLE_ACTOR_TYPE.SYSTEM,
      );
    }

    const now = this.resolveTransitionTimestamp(input.now);
    const cancellation = OrderCancellationDetails.create({
      cancelledByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.SYSTEM,
      cancelledByUserId: null,
      cancellationCategory: ORDER_CANCELLATION_CATEGORY.SYSTEM_EXPIRED,
      reason: input.reason,
      cancelledAt: now,
    });
    this.applyCancellation(this._status, cancellation);
  }

  requiresPromotionConfirmation(): boolean {
    return (
      this._promotionReservationKey !== null &&
      this._promotionReservationStatus ===
        ORDER_PROMOTION_RESERVATION_STATUS.RESERVED
    );
  }

  requiresPromotionReleaseOnCancel(): boolean {
    return (
      this._promotionReservationKey !== null &&
      this._promotionReservationStatus ===
        ORDER_PROMOTION_RESERVATION_STATUS.RESERVED
    );
  }

  pullDomainEvents(): readonly OrderDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents.length = 0;
    return Object.freeze(events);
  }

  get id(): string {
    return this.getId().getValue();
  }

  get orderNumber(): OrderNumber {
    return this._orderNumber;
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get branchId(): string {
    return this._branchId;
  }

  get branchSnapshot(): OrderBranchSnapshot {
    return this._branchSnapshot;
  }

  get customerId(): string {
    return this._customerId;
  }

  get placedByUserId(): string {
    return this._placedByUserId;
  }

  get sourceCartId(): string | null {
    return this._sourceCartId;
  }

  get status(): OrderStatus {
    return this._status;
  }

  get paymentStatus(): OrderPaymentStatus {
    return this._paymentStatus;
  }

  get paidAt(): Date | null {
    return this._paidAt ? new Date(this._paidAt.getTime()) : null;
  }

  isPaid(): boolean {
    return (
      this._paymentStatus === ORDER_PAYMENT_STATUS.PAID ||
      this._paymentStatus === ORDER_PAYMENT_STATUS.PARTIALLY_REFUNDED
    );
  }

  get fulfillment(): OrderFulfillmentDetails {
    return this._fulfillment;
  }

  get items(): readonly OrderItem[] {
    return this._items;
  }

  get pricingSnapshot(): OrderPricingBreakdown {
    return this._pricingSnapshot;
  }

  get promotionReservationKey(): string | null {
    return this._promotionReservationKey;
  }

  get promotionReservationStatus(): OrderPromotionReservationStatus {
    return this._promotionReservationStatus;
  }

  get idempotencyKey(): string | null {
    return this._idempotencyKey;
  }

  get requestFingerprint(): string | null {
    return this._requestFingerprint;
  }

  get cancellation(): OrderCancellationDetails | null {
    return this._cancellation;
  }

  get statusHistory(): readonly OrderStatusHistoryEntry[] {
    return Object.freeze([...this._statusHistory]);
  }

  get placedAt(): Date {
    return new Date(this._placedAt.getTime());
  }

  get confirmedAt(): Date | null {
    return this._confirmedAt ? new Date(this._confirmedAt.getTime()) : null;
  }

  get preparingStartedAt(): Date | null {
    return this._preparingStartedAt
      ? new Date(this._preparingStartedAt.getTime())
      : null;
  }

  get readyAt(): Date | null {
    return this._readyAt ? new Date(this._readyAt.getTime()) : null;
  }

  get completedAt(): Date | null {
    return this._completedAt ? new Date(this._completedAt.getTime()) : null;
  }

  get cancelledAt(): Date | null {
    return this._cancelledAt ? new Date(this._cancelledAt.getTime()) : null;
  }

  get createdAt(): Date {
    return new Date(this._createdAt.getTime());
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt.getTime());
  }

  get version(): number {
    return this._version;
  }

  private resolveTransitionTimestamp(nowInput?: Date): Date {
    const now = assertValidOrderTimestamp(nowInput ?? new Date(), 'now');
    if (now.getTime() < this._updatedAt.getTime()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.TIMESTAMP_INVALID,
        'Order transition timestamp cannot predate the previous update timestamp.',
      );
    }
    return now;
  }

  private applyCancellation(
    expectedPreviousStatus: OrderStatus,
    cancellation: OrderCancellationDetails,
  ): void {
    const previousStatus = expectedPreviousStatus;
    const now = cancellation.cancelledAt;
    this._status = ORDER_STATUS.CANCELLED;
    this._cancellation = cancellation;
    this._cancelledAt = now;
    this._updatedAt = now;

    if (
      this._promotionReservationStatus ===
      ORDER_PROMOTION_RESERVATION_STATUS.RESERVED
    ) {
      this._promotionReservationStatus =
        ORDER_PROMOTION_RESERVATION_STATUS.RELEASED;
    }

    this._statusHistory.push(
      OrderStatusHistoryEntry.create({
        fromStatus: previousStatus,
        toStatus: ORDER_STATUS.CANCELLED,
        changedByActorType: cancellation.cancelledByActorType,
        changedByUserId: cancellation.cancelledByUserId,
        reason: cancellation.reason,
        occurredAt: now,
      }),
    );

    this._domainEvents.push({
      eventType: 'order.cancelled',
      occurredAt: now,
      orderId: this.id,
      orderNumber: this._orderNumber.value,
      organizationId: this._organizationId,
      branchId: this._branchId,
      customerId: this._customerId,
      previousStatus,
      cancelledByActorType: cancellation.cancelledByActorType,
      cancelledByUserId: cancellation.cancelledByUserId,
      cancellationCategory: cancellation.cancellationCategory,
      reason: cancellation.reason,
      promotionReservationStatus: this._promotionReservationStatus,
    });
  }

  private static validateAndNormalizeProps(
    input: ReconstituteOrderInput,
  ): ReconstituteOrderInput {
    if (!(input.id instanceof UniqueId)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ID_REQUIRED,
        'Order ID must be a UniqueId instance.',
      );
    }

    if (!(input.orderNumber instanceof OrderNumber)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ORDER_NUMBER_INVALID,
        'orderNumber must be an OrderNumber instance.',
      );
    }

    if (!(input.branchSnapshot instanceof OrderBranchSnapshot)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.BRANCH_ID_REQUIRED,
        'branchSnapshot must be an OrderBranchSnapshot instance.',
      );
    }

    if (!(input.fulfillment instanceof OrderFulfillmentDetails)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FULFILLMENT_TYPE_INVALID,
        'fulfillment must be an OrderFulfillmentDetails instance.',
      );
    }

    if (!(input.pricingSnapshot instanceof OrderPricingBreakdown)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'pricingSnapshot must be an OrderPricingBreakdown instance.',
      );
    }

    if (!Object.values(ORDER_STATUS).includes(input.status)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_TRANSITION_NOT_ALLOWED,
        `Invalid order status "${String(input.status)}".`,
      );
    }

    if (
      !Object.values(ORDER_PROMOTION_RESERVATION_STATUS).includes(
        input.promotionReservationStatus,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
        `Invalid promotion reservation status "${String(input.promotionReservationStatus)}".`,
      );
    }

    if (!Number.isSafeInteger(input.version) || input.version < 1) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.VERSION_INVALID,
        'Order version must be a positive safe integer.',
      );
    }

    const customerId = normalizeRequiredOrderText(
      input.customerId,
      ORDER_ERROR_CODE.CUSTOMER_ID_REQUIRED,
      'customerId',
    );
    const placedByUserId = normalizeRequiredOrderText(
      input.placedByUserId,
      ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
      'placedByUserId',
    );
    const sourceCartId = normalizeOptionalOrderText(
      input.sourceCartId,
      'sourceCartId',
    );

    const idempotencyKey = normalizeOptionalOrderText(
      input.idempotencyKey,
      'idempotencyKey',
      128,
    );
    const requestFingerprint = normalizeOptionalOrderText(
      input.requestFingerprint,
      'requestFingerprint',
      128,
    );
    if ((idempotencyKey === null) !== (requestFingerprint === null)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.IDEMPOTENCY_PAIR_INVALID,
        'idempotencyKey and requestFingerprint must either both be null or both be provided.',
      );
    }

    const promotionReservationKey = normalizeOptionalOrderText(
      input.promotionReservationKey,
      'promotionReservationKey',
      255,
    );
    Order.assertPromotionReservationInvariant(
      input.pricingSnapshot,
      promotionReservationKey,
      input.promotionReservationStatus,
      input.status,
    );

    const normalizedItems = Order.validateItemsAndReconcile(
      input.items,
      input.pricingSnapshot,
    );
    const normalizedHistory = Order.validateStatusHistory(
      input.statusHistory,
      input.status,
    );

    const placedAt = assertValidOrderTimestamp(input.placedAt, 'placedAt');
    const confirmedAt = input.confirmedAt
      ? assertValidOrderTimestamp(input.confirmedAt, 'confirmedAt')
      : null;
    const preparingStartedAt = input.preparingStartedAt
      ? assertValidOrderTimestamp(
          input.preparingStartedAt,
          'preparingStartedAt',
        )
      : null;
    const readyAt = input.readyAt
      ? assertValidOrderTimestamp(input.readyAt, 'readyAt')
      : null;
    const completedAt = input.completedAt
      ? assertValidOrderTimestamp(input.completedAt, 'completedAt')
      : null;
    const cancelledAt = input.cancelledAt
      ? assertValidOrderTimestamp(input.cancelledAt, 'cancelledAt')
      : null;
    const createdAt = assertValidOrderTimestamp(input.createdAt, 'createdAt');
    const updatedAt = assertValidOrderTimestamp(input.updatedAt, 'updatedAt');

    const cancellation = input.cancellation ?? null;
    if (
      cancellation !== null &&
      !(cancellation instanceof OrderCancellationDetails)
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        'cancellation must be an OrderCancellationDetails instance or null.',
      );
    }

    Order.assertLifecycleConsistency({
      status: input.status,
      placedAt,
      confirmedAt,
      preparingStartedAt,
      readyAt,
      completedAt,
      cancelledAt,
      updatedAt,
      cancellation,
      hasPromotions: input.pricingSnapshot.appliedPromotions.length > 0,
      promotionReservationStatus: input.promotionReservationStatus,
    });

    return {
      id: input.id,
      orderNumber: input.orderNumber,
      branchSnapshot: input.branchSnapshot,
      customerId,
      placedByUserId,
      sourceCartId,
      status: input.status,
      paymentStatus: input.paymentStatus ?? ORDER_PAYMENT_STATUS.UNPAID,
      paidAt: input.paidAt ?? null,
      fulfillment: input.fulfillment,
      items: normalizedItems,
      pricingSnapshot: input.pricingSnapshot,
      promotionReservationKey,
      promotionReservationStatus: input.promotionReservationStatus,
      idempotencyKey,
      requestFingerprint,
      cancellation,
      statusHistory: normalizedHistory,
      placedAt,
      confirmedAt,
      preparingStartedAt,
      readyAt,
      completedAt,
      cancelledAt,
      createdAt,
      updatedAt,
      version: input.version,
    };
  }

  private static assertPromotionReservationInvariant(
    pricingSnapshot: OrderPricingBreakdown,
    promotionReservationKey: string | null,
    promotionReservationStatus: OrderPromotionReservationStatus,
    status: OrderStatus,
  ): void {
    const hasPromotions = pricingSnapshot.appliedPromotions.length > 0;
    if (hasPromotions) {
      if (promotionReservationKey === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
          'An order with applied promotions requires a promotionReservationKey.',
        );
      }

      if (
        promotionReservationStatus === ORDER_PROMOTION_RESERVATION_STATUS.NONE
      ) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
          'An order with applied promotions cannot have reservation status NONE.',
        );
      }

      if (
        (status === ORDER_STATUS.CONFIRMED ||
          status === ORDER_STATUS.PREPARING ||
          status === ORDER_STATUS.READY ||
          status === ORDER_STATUS.COMPLETED) &&
        promotionReservationStatus !==
          ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED
      ) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
          `Order in status "${status}" with applied promotions must have REDEEMED promotion status.`,
        );
      }
      return;
    }

    if (promotionReservationKey !== null) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
        'An order without applied promotions cannot carry a promotionReservationKey.',
      );
    }

    if (
      promotionReservationStatus !== ORDER_PROMOTION_RESERVATION_STATUS.NONE
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
        'An order without applied promotions must have promotion reservation status NONE.',
      );
    }
  }

  private static validateItemsAndReconcile(
    items: readonly OrderItem[],
    pricingSnapshot: OrderPricingBreakdown,
  ): readonly OrderItem[] {
    if (!Array.isArray(items) || items.length === 0) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.EMPTY_ITEMS,
        'Order must contain at least one item.',
      );
    }

    const sortedItems = [...items].sort((a, b) => a.lineOrder - b.lineOrder);
    const seenOfferingIds = new Set<string>();
    const seenLineOrders = new Set<number>();
    const itemByOfferingId = new Map<string, OrderItem>();

    for (const item of sortedItems) {
      if (!(item instanceof OrderItem)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.INVALID_DATA,
          'Order items must be OrderItem instances.',
        );
      }

      if (seenOfferingIds.has(item.branchMenuItemId)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.DUPLICATE_LINE_ITEM,
          `Duplicate branchMenuItemId "${item.branchMenuItemId}" in order.`,
        );
      }

      if (seenLineOrders.has(item.lineOrder)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.LINE_ORDER_INVALID,
          `Duplicate lineOrder "${item.lineOrder}" in order.`,
        );
      }

      seenOfferingIds.add(item.branchMenuItemId);
      seenLineOrders.add(item.lineOrder);
      itemByOfferingId.set(item.branchMenuItemId, item);
    }

    const summedItemsSubtotal = OrderMoney.sumBigInt(
      sortedItems.map((item) => item.pricing.lineTotal),
      'itemsSubtotal',
      pricingSnapshot.currency,
    );
    if (summedItemsSubtotal !== pricingSnapshot.itemsSubtotal.toBigInt()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Sum of order item line totals does not equal pricingSnapshot.itemsSubtotal.',
      );
    }

    const summedLineDiscounts = OrderMoney.sumBigInt(
      sortedItems.map((item) => item.pricing.lineDiscountTotal),
      'lineDiscountsTotal',
      pricingSnapshot.currency,
    );
    if (summedLineDiscounts !== pricingSnapshot.lineDiscountsTotal.toBigInt()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Sum of order item line discounts does not equal pricingSnapshot.lineDiscountsTotal.',
      );
    }

    const summedOrderAllocations = OrderMoney.sumBigInt(
      sortedItems.map((item) => item.pricing.orderDiscountAllocated),
      'orderDiscountsTotal',
      pricingSnapshot.currency,
    );
    if (
      summedOrderAllocations !== pricingSnapshot.orderDiscountsTotal.toBigInt()
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        'Sum of order item allocated order discounts does not equal pricingSnapshot.orderDiscountsTotal.',
      );
    }

    const allocatedByOffering = new Map<string, bigint>();
    for (const promotion of pricingSnapshot.appliedPromotions) {
      for (const allocation of promotion.lineAllocations) {
        if (!itemByOfferingId.has(allocation.branchMenuItemId)) {
          throw new InvalidOrderDataError(
            ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
            `Promotion allocation references unknown order item "${allocation.branchMenuItemId}".`,
          );
        }

        const current =
          allocatedByOffering.get(allocation.branchMenuItemId) ?? 0n;
        allocatedByOffering.set(
          allocation.branchMenuItemId,
          current + allocation.allocatedDiscount.toBigInt(),
        );
      }
    }

    for (const item of sortedItems) {
      const allocated = allocatedByOffering.get(item.branchMenuItemId) ?? 0n;
      if (allocated !== item.pricing.totalDiscount.toBigInt()) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
          `Allocated promotion discounts for item "${item.branchMenuItemId}" do not equal item totalDiscount.`,
        );
      }
    }

    return Object.freeze(sortedItems);
  }

  private static validateStatusHistory(
    history: readonly OrderStatusHistoryEntry[],
    currentStatus: OrderStatus,
  ): readonly OrderStatusHistoryEntry[] {
    if (!Array.isArray(history) || history.length === 0) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
        'Order must contain at least one status history entry.',
      );
    }

    for (let index = 0; index < history.length; index += 1) {
      const entry = history[index];
      if (!(entry instanceof OrderStatusHistoryEntry)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
          'statusHistory entries must be OrderStatusHistoryEntry instances.',
        );
      }

      if (index === 0) {
        if (
          entry.fromStatus !== null ||
          entry.toStatus !== ORDER_STATUS.PENDING
        ) {
          throw new InvalidOrderDataError(
            ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
            'First statusHistory entry must transition from null to PENDING.',
          );
        }
      } else {
        const previous = history[index - 1]!;
        if (entry.fromStatus !== previous.toStatus) {
          throw new InvalidOrderDataError(
            ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
            `Discontinuous statusHistory transition from "${String(entry.fromStatus)}" after "${previous.toStatus}".`,
          );
        }

        if (entry.occurredAt.getTime() < previous.occurredAt.getTime()) {
          throw new InvalidOrderDataError(
            ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
            'statusHistory timestamps must be monotonically non-decreasing.',
          );
        }
      }
    }

    const lastEntry = history[history.length - 1]!;
    if (lastEntry.toStatus !== currentStatus) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
        `Last statusHistory entry "${lastEntry.toStatus}" does not match current order status "${currentStatus}".`,
      );
    }

    return history;
  }

  private static assertLifecycleConsistency(input: {
    readonly status: OrderStatus;
    readonly placedAt: Date;
    readonly confirmedAt: Date | null;
    readonly preparingStartedAt: Date | null;
    readonly readyAt: Date | null;
    readonly completedAt: Date | null;
    readonly cancelledAt: Date | null;
    readonly updatedAt: Date;
    readonly cancellation: OrderCancellationDetails | null;
    readonly hasPromotions: boolean;
    readonly promotionReservationStatus: OrderPromotionReservationStatus;
  }): void {
    const timestampsInOrder: Array<[string, Date | null]> = [
      ['confirmedAt', input.confirmedAt],
      ['preparingStartedAt', input.preparingStartedAt],
      ['readyAt', input.readyAt],
      ['completedAt', input.completedAt],
    ];
    let previousMs = input.placedAt.getTime();
    for (const [label, ts] of timestampsInOrder) {
      if (ts !== null) {
        if (ts.getTime() < previousMs) {
          throw new InvalidOrderDataError(
            ORDER_ERROR_CODE.TIMESTAMP_INVALID,
            `${label} cannot predate the preceding lifecycle timestamp.`,
          );
        }
        previousMs = ts.getTime();
      }
    }

    if (
      input.cancelledAt !== null &&
      input.cancelledAt.getTime() < previousMs
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.TIMESTAMP_INVALID,
        'cancelledAt cannot predate earlier lifecycle timestamps.',
      );
    }

    if (input.updatedAt.getTime() < input.placedAt.getTime()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.TIMESTAMP_INVALID,
        'updatedAt cannot predate placedAt.',
      );
    }

    if (input.status === ORDER_STATUS.CANCELLED) {
      if (input.cancellation === null || input.cancelledAt === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.INVALID_DATA,
          'Cancelled order must include cancellation details and cancelledAt timestamp.',
        );
      }
      if (input.completedAt !== null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.INVALID_DATA,
          'Cancelled order cannot carry completedAt.',
        );
      }
      if (input.readyAt !== null && input.preparingStartedAt === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.INVALID_DATA,
          'Cancelled order with readyAt requires preparingStartedAt.',
        );
      }
      if (input.preparingStartedAt !== null && input.confirmedAt === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.INVALID_DATA,
          'Cancelled order with preparingStartedAt requires confirmedAt.',
        );
      }
      if (input.hasPromotions) {
        const expectedPromoStatus =
          input.confirmedAt === null
            ? ORDER_PROMOTION_RESERVATION_STATUS.RELEASED
            : ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED;
        if (input.promotionReservationStatus !== expectedPromoStatus) {
          throw new InvalidOrderDataError(
            ORDER_ERROR_CODE.PROMOTION_RESERVATION_INVARIANT_FAILED,
            `Cancelled order promotion reservation status must be "${expectedPromoStatus}".`,
          );
        }
      }
      return;
    }

    if (input.cancellation !== null || input.cancelledAt !== null) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        'Non-cancelled order cannot carry cancellation details or cancelledAt.',
      );
    }

    const requiresConfirmed =
      input.status === ORDER_STATUS.CONFIRMED ||
      input.status === ORDER_STATUS.PREPARING ||
      input.status === ORDER_STATUS.READY ||
      input.status === ORDER_STATUS.COMPLETED;
    const requiresPreparing =
      input.status === ORDER_STATUS.PREPARING ||
      input.status === ORDER_STATUS.READY ||
      input.status === ORDER_STATUS.COMPLETED;
    const requiresReady =
      input.status === ORDER_STATUS.READY ||
      input.status === ORDER_STATUS.COMPLETED;
    const requiresCompleted = input.status === ORDER_STATUS.COMPLETED;

    if (requiresConfirmed !== (input.confirmedAt !== null)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `confirmedAt presence is inconsistent with order status "${input.status}".`,
      );
    }

    if (requiresPreparing !== (input.preparingStartedAt !== null)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `preparingStartedAt presence is inconsistent with order status "${input.status}".`,
      );
    }

    if (requiresReady !== (input.readyAt !== null)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `readyAt presence is inconsistent with order status "${input.status}".`,
      );
    }

    if (requiresCompleted !== (input.completedAt !== null)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `completedAt presence is inconsistent with order status "${input.status}".`,
      );
    }
  }
}
