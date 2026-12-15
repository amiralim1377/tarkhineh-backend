import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { CartItem, type ReconstituteCartItemInput } from './cart-item.js';
import { type CartOwner } from '../types/cart-owner.type.js';
import type { CartItemSnapshot } from '../types/cart-item-snapshot.type.js';
import { CartQuantity } from '../value-objects/cart-quantity.vo.js';
import { CartStatus } from '../enums/cart-status.enum.js';
import {
  InvalidCartDataError,
  CART_CODE,
  type CartDataErrorCode,
} from '../errors/invalid-cart-data.error.js';
import { CartNotActiveDomainError } from '../errors/cart-not-active.error.js';
import { CartBranchMismatchDomainError } from '../errors/cart-branch-mismatch.error.js';
import { CartItemNotFoundDomainError } from '../errors/cart-item-not-found.error.js';
import { CartCannotConvertEmptyDomainError } from '../errors/cart-cannot-convert-empty.error.js';
import { CartStatusTransitionNotAllowedDomainError } from '../errors/cart-status-transition-not-allowed.error.js';
import { CartOwnerMismatchDomainError } from '../errors/cart-owner-mismatch.error.js';
import { CartOwnerType } from '../enums/cart-owner-type.enum.js';
import { CartItemQuantityWouldBecomeNonPositiveDomainError } from '../errors/cart-item-quantity-would-become-non-positive.error.js';

interface CartProps {
  readonly id: UniqueId;
  readonly owner: CartOwner;
  readonly branchId: string | null;
  readonly items: readonly CartItem[];
  readonly status: CartStatus;
  readonly convertedToOrderId: string | null;
  readonly mergedIntoCartId: string | null;
  readonly replacedByCartId: string | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly lastActivityAt: Date;
}

export interface CreateCartInput {
  readonly owner: CartOwner;
}

export interface ReconstituteCartInput {
  readonly id: string;
  readonly owner: CartOwner;
  readonly branchId: string | null;
  readonly items: readonly ReconstituteCartItemInput[];
  readonly status: CartStatus;
  readonly convertedToOrderId: string | null;
  readonly mergedIntoCartId: string | null;
  readonly replacedByCartId: string | null;
  readonly version?: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly lastActivityAt: Date;
}

export interface AddCartItemInput {
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export class Cart extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private _owner: CartOwner;
  private _branchId: string | null;
  private readonly _items: CartItem[];
  private _status: CartStatus;
  private _convertedToOrderId: string | null;
  private _mergedIntoCartId: string | null;
  private _replacedByCartId: string | null;
  private readonly _version: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private _lastActivityAt: Date;

  private constructor(props: CartProps) {
    super(props.id);

    this._id = props.id;
    this._owner = Cart.copyOwner(props.owner);
    this._branchId = props.branchId;
    this._items = [...props.items];
    this._status = props.status;
    this._convertedToOrderId = props.convertedToOrderId;
    this._mergedIntoCartId = props.mergedIntoCartId;
    this._replacedByCartId = props.replacedByCartId;
    this._version = props.version;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
    this._lastActivityAt = new Date(props.lastActivityAt);
  }

  // Factory methods
  static create(input: CreateCartInput): Cart {
    const now = new Date();

    const props: CartProps = {
      id: new UniqueId(),
      owner: this.normalizeOwner(input.owner),
      branchId: null,
      items: [],
      status: CartStatus.ACTIVE,
      convertedToOrderId: null,
      mergedIntoCartId: null,
      replacedByCartId: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
      lastActivityAt: now,
    };

    this.validate(props);

    return new Cart(props);
  }

  static reconstitute(input: ReconstituteCartInput): Cart {
    if (!Array.isArray(input.items)) {
      throw new InvalidCartDataError(
        CART_CODE.ITEMS_INVALID,
        'Cart items must be an array.',
      );
    }

    const props: CartProps = {
      id: this.requireId(input.id),
      owner: this.normalizeOwner(input.owner),
      branchId: this.normalizeOptionalText(
        input.branchId,
        CART_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      items: input.items.map((item) => CartItem.reconstitute(item)),
      status: input.status,
      convertedToOrderId: this.normalizeOptionalText(
        input.convertedToOrderId,
        CART_CODE.ORDER_ID_REQUIRED,
        'Order ID is invalid.',
      ),
      mergedIntoCartId: this.normalizeOptionalText(
        input.mergedIntoCartId,
        CART_CODE.TARGET_CART_ID_REQUIRED,
        'Target cart ID is invalid.',
      ),
      replacedByCartId: this.normalizeOptionalText(
        input.replacedByCartId,
        CART_CODE.TARGET_CART_ID_REQUIRED,
        'Replacement cart ID is invalid.',
      ),
      version: input.version ?? 1,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
      lastActivityAt: input.lastActivityAt,
    };

    this.validate(props);

    return new Cart(props);
  }

  // ID management
  private static requireId(id: string): UniqueId {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new InvalidCartDataError(
        CART_CODE.ID_REQUIRED,
        'Cart ID is required.',
      );
    }

    return new UniqueId(id.trim());
  }

  // Owner management
  private static copyOwner(owner: CartOwner): CartOwner {
    if (owner.type === CartOwnerType.CUSTOMER) {
      return Object.freeze({
        type: CartOwnerType.CUSTOMER,
        customerId: owner.customerId,
      });
    }

    return Object.freeze({
      type: CartOwnerType.GUEST,
      guestId: owner.guestId,
    });
  }

  private static normalizeOwner(owner: CartOwner): CartOwner {
    if (!owner || typeof owner !== 'object') {
      throw new InvalidCartDataError(
        CART_CODE.OWNER_TYPE_INVALID,
        'Cart owner is invalid.',
      );
    }

    if (owner.type === CartOwnerType.CUSTOMER) {
      return Object.freeze({
        type: CartOwnerType.CUSTOMER,
        customerId: this.normalizeRequiredText(
          owner.customerId,
          CART_CODE.OWNER_ID_REQUIRED,
          'Customer ID is required.',
        ),
      });
    }

    if (owner.type === CartOwnerType.GUEST) {
      return Object.freeze({
        type: CartOwnerType.GUEST,
        guestId: this.normalizeRequiredText(
          owner.guestId,
          CART_CODE.OWNER_ID_REQUIRED,
          'Guest ID is required.',
        ),
      });
    }

    throw new InvalidCartDataError(
      CART_CODE.OWNER_TYPE_INVALID,
      'Cart owner type is invalid.',
    );
  }

  // Normalization

  private static normalizeRequiredText(
    value: string,
    code: CartDataErrorCode,
    message: string,
  ): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidCartDataError(code, message);
    }

    return value.trim();
  }

  private static normalizeOptionalText(
    value: string | null,
    code: CartDataErrorCode,
    message: string,
  ): string | null {
    if (value === null) {
      return null;
    }

    return this.normalizeRequiredText(value, code, message);
  }

  // Validation

  private static validate(props: CartProps): void {
    if (!(props.id instanceof UniqueId)) {
      throw new TypeError('Cart ID must be a UniqueId.');
    }

    if (!Object.values(CartStatus).includes(props.status)) {
      throw new InvalidCartDataError(
        CART_CODE.STATUS_INVALID,
        'Cart status is invalid.',
      );
    }

    if (!Array.isArray(props.items)) {
      throw new InvalidCartDataError(
        CART_CODE.ITEMS_INVALID,
        'Cart items must be an array.',
      );
    }

    const itemIds = new Set<string>();
    const branchMenuItemIds = new Set<string>();

    for (const item of props.items) {
      if (!(item instanceof CartItem)) {
        throw new InvalidCartDataError(
          CART_CODE.ITEMS_INVALID,
          'Cart contains an invalid item.',
        );
      }

      if (
        itemIds.has(item.id) ||
        branchMenuItemIds.has(item.branchMenuItemId)
      ) {
        throw new InvalidCartDataError(
          CART_CODE.DUPLICATE_ITEM,
          'Cart cannot contain duplicate items.',
        );
      }

      itemIds.add(item.id);
      branchMenuItemIds.add(item.branchMenuItemId);
    }

    if (props.items.length === 0 && props.branchId !== null) {
      throw new InvalidCartDataError(
        CART_CODE.ITEMS_INVALID,
        'An empty cart cannot be assigned to a branch.',
      );
    }

    if (props.items.length > 0 && props.branchId === null) {
      throw new InvalidCartDataError(
        CART_CODE.BRANCH_ID_REQUIRED,
        'A cart containing items must belong to a branch.',
      );
    }

    if (
      props.branchId !== null &&
      (typeof props.branchId !== 'string' || props.branchId.trim().length === 0)
    ) {
      throw new InvalidCartDataError(
        CART_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is invalid.',
      );
    }

    this.validateLifecycleReferences(props);

    if (!Number.isSafeInteger(props.version) || props.version < 1) {
      throw new InvalidCartDataError(
        CART_CODE.STATUS_INVALID,
        'Cart version must be a positive safe integer.',
      );
    }

    this.validateTimestamps(props);
  }

  private static validateLifecycleReferences(props: CartProps): void {
    switch (props.status) {
      case CartStatus.CONVERTED:
        if (
          props.items.length === 0 ||
          props.convertedToOrderId === null ||
          props.mergedIntoCartId !== null ||
          props.replacedByCartId !== null
        ) {
          throw new InvalidCartDataError(
            CART_CODE.STATUS_INVALID,
            'Converted cart lifecycle references are invalid.',
          );
        }
        return;

      case CartStatus.MERGED:
        if (
          props.mergedIntoCartId === null ||
          props.mergedIntoCartId === props.id.getValue() ||
          props.convertedToOrderId !== null ||
          props.replacedByCartId !== null
        ) {
          throw new InvalidCartDataError(
            CART_CODE.STATUS_INVALID,
            'Merged cart lifecycle references are invalid.',
          );
        }
        return;

      case CartStatus.REPLACED:
        if (
          props.replacedByCartId === null ||
          props.replacedByCartId === props.id.getValue() ||
          props.convertedToOrderId !== null ||
          props.mergedIntoCartId !== null
        ) {
          throw new InvalidCartDataError(
            CART_CODE.STATUS_INVALID,
            'Replaced cart lifecycle references are invalid.',
          );
        }
        return;

      default:
        if (
          props.convertedToOrderId !== null ||
          props.mergedIntoCartId !== null ||
          props.replacedByCartId !== null
        ) {
          throw new InvalidCartDataError(
            CART_CODE.STATUS_INVALID,
            'Cart lifecycle references do not match its status.',
          );
        }
    }
  }

  private static validateTimestamps(
    timestamps: Pick<CartProps, 'createdAt' | 'updatedAt' | 'lastActivityAt'>,
  ): void {
    const { createdAt, updatedAt, lastActivityAt } = timestamps;

    if (
      !(createdAt instanceof Date) ||
      Number.isNaN(createdAt.getTime()) ||
      !(updatedAt instanceof Date) ||
      Number.isNaN(updatedAt.getTime()) ||
      !(lastActivityAt instanceof Date) ||
      Number.isNaN(lastActivityAt.getTime()) ||
      createdAt.getTime() > updatedAt.getTime() ||
      createdAt.getTime() > lastActivityAt.getTime() ||
      lastActivityAt.getTime() > updatedAt.getTime()
    ) {
      throw new InvalidCartDataError(
        CART_CODE.TIMESTAMPS_INVALID,
        'Cart timestamps are invalid.',
      );
    }
  }

  // Private helpers

  private touch(): void {
    this._updatedAt = new Date();
  }

  private touchActivity(): void {
    const now = new Date();

    this._updatedAt = now;
    this._lastActivityAt = now;
  }

  private assertActive(): void {
    if (!this.isActive()) {
      throw new CartNotActiveDomainError();
    }
  }

  private findItemIndex(cartItemId: string): number {
    const normalizedId = Cart.normalizeRequiredText(
      cartItemId,
      CART_CODE.ID_REQUIRED,
      'Cart item ID is required.',
    );

    const index = this._items.findIndex((item) => item.id === normalizedId);

    if (index === -1) {
      throw new CartItemNotFoundDomainError(normalizedId);
    }

    return index;
  }

  private removeItemAt(index: number): void {
    this._items.splice(index, 1);

    if (this._items.length === 0) {
      this._branchId = null;
    }

    this.touchActivity();
  }

  private normalizeTargetCartId(targetCartId: string): string {
    const normalizedId = Cart.normalizeRequiredText(
      targetCartId,
      CART_CODE.TARGET_CART_ID_REQUIRED,
      'Target cart ID is required.',
    );

    if (normalizedId === this.id) {
      throw new InvalidCartDataError(
        CART_CODE.TARGET_CART_ID_INVALID,
        'A cart cannot reference itself as a target cart.',
      );
    }

    return normalizedId;
  }

  private throwStatusTransitionNotAllowed(targetStatus: CartStatus): never {
    throw new CartStatusTransitionNotAllowedDomainError(
      this._status,
      targetStatus,
    );
  }

  private toSnapshot(item: CartItem): CartItemSnapshot {
    return Object.freeze({
      id: item.id,
      branchMenuItemId: item.branchMenuItemId,
      quantity: item.quantity.getValue(),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  // Getters

  get id(): string {
    return this._id.getValue();
  }

  get owner(): CartOwner {
    return Cart.copyOwner(this._owner);
  }

  get branchId(): string | null {
    return this._branchId;
  }

  get items(): readonly CartItemSnapshot[] {
    return Object.freeze(this._items.map((item) => this.toSnapshot(item)));
  }

  get status(): CartStatus {
    return this._status;
  }

  get convertedToOrderId(): string | null {
    return this._convertedToOrderId;
  }

  get mergedIntoCartId(): string | null {
    return this._mergedIntoCartId;
  }

  get replacedByCartId(): string | null {
    return this._replacedByCartId;
  }

  get version(): number {
    return this._version;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt);
  }

  get lastActivityAt(): Date {
    return new Date(this._lastActivityAt);
  }

  get lineCount(): number {
    return this._items.length;
  }

  get totalQuantity(): number {
    return this._items.reduce(
      (total, item) => total + item.quantity.getValue(),
      0,
    );
  }

  // State checks

  isActive(): boolean {
    return this._status === CartStatus.ACTIVE;
  }

  isAbandoned(): boolean {
    return this._status === CartStatus.ABANDONED;
  }

  isEmpty(): boolean {
    return this._items.length === 0;
  }

  isConverted(): boolean {
    return this._status === CartStatus.CONVERTED;
  }

  isMerged(): boolean {
    return this._status === CartStatus.MERGED;
  }

  isReplaced(): boolean {
    return this._status === CartStatus.REPLACED;
  }

  isExpired(): boolean {
    return this._status === CartStatus.EXPIRED;
  }

  hasItems(): boolean {
    return this._items.length > 0;
  }

  // Ownership checks

  isOwnedByCustomer(customerId: string): boolean {
    return (
      this._owner.type === CartOwnerType.CUSTOMER &&
      typeof customerId === 'string' &&
      this._owner.customerId === customerId.trim()
    );
  }

  isOwnedByGuest(guestId: string): boolean {
    return (
      this._owner.type === CartOwnerType.GUEST &&
      typeof guestId === 'string' &&
      this._owner.guestId === guestId.trim()
    );
  }

  // Cart item behaviors

  addItem(input: AddCartItemInput): CartItemSnapshot {
    this.assertActive();

    const branchId = Cart.normalizeRequiredText(
      input.branchId,
      CART_CODE.BRANCH_ID_REQUIRED,
      'Branch ID is required.',
    );

    const branchMenuItemId = Cart.normalizeRequiredText(
      input.branchMenuItemId,
      CART_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
      'Branch menu item ID is required.',
    );

    const quantity = CartQuantity.create(input.quantity);

    if (this._branchId !== null && this._branchId !== branchId) {
      throw new CartBranchMismatchDomainError(this._branchId, branchId);
    }

    const existingItem = this._items.find((item) =>
      item.isForBranchMenuItem(branchMenuItemId),
    );

    if (existingItem) {
      existingItem.increaseQuantity(quantity.getValue());
      this.touchActivity();

      return this.toSnapshot(existingItem);
    }

    const item = CartItem.create({
      branchMenuItemId,
      quantity: quantity.getValue(),
    });

    if (this._branchId === null) {
      this._branchId = branchId;
    }

    this._items.push(item);
    this.touchActivity();

    return this.toSnapshot(item);
  }

  removeItem(cartItemId: string): void {
    this.assertActive();

    const index = this.findItemIndex(cartItemId);

    this.removeItemAt(index);
  }

  changeItemQuantity(cartItemId: string, quantity: number): void {
    this.assertActive();

    const index = this.findItemIndex(cartItemId);
    const item = this._items[index];

    const newQuantity = CartQuantity.create(quantity);

    if (item.quantity.equals(newQuantity)) {
      return;
    }

    item.changeQuantity(newQuantity.getValue());
    this.touchActivity();
  }

  increaseItemQuantity(cartItemId: string, amount: number = 1): void {
    this.assertActive();

    const index = this.findItemIndex(cartItemId);
    const item = this._items[index];

    item.increaseQuantity(amount);
    this.touchActivity();
  }

  decreaseItemQuantity(cartItemId: string, amount: number = 1): void {
    this.assertActive();

    const index = this.findItemIndex(cartItemId);
    const item = this._items[index];

    const decrement = CartQuantity.create(amount);

    const currentQuantity = item.quantity.getValue();
    const decrementAmount = decrement.getValue();

    if (decrementAmount > currentQuantity) {
      throw new CartItemQuantityWouldBecomeNonPositiveDomainError(
        currentQuantity,
        decrementAmount,
      );
    }

    if (decrementAmount === currentQuantity) {
      this.removeItemAt(index);
      return;
    }

    item.decreaseQuantity(decrementAmount);
    this.touchActivity();
  }

  clear(): void {
    this.assertActive();

    if (this.isEmpty()) {
      return;
    }

    this._items.length = 0;
    this._branchId = null;

    this.touchActivity();
  }

  // Ownership transition
  claimByCustomer(customerId: string): void {
    const normalizedCustomerId = Cart.normalizeRequiredText(
      customerId,
      CART_CODE.OWNER_ID_REQUIRED,
      'Customer ID is required.',
    );

    if (this._owner.type === CartOwnerType.CUSTOMER) {
      if (this._owner.customerId === normalizedCustomerId) {
        return;
      }

      throw new CartOwnerMismatchDomainError();
    }

    if (
      this._status !== CartStatus.ACTIVE &&
      this._status !== CartStatus.ABANDONED
    ) {
      throw new CartNotActiveDomainError();
    }

    this._owner = Object.freeze({
      type: CartOwnerType.CUSTOMER,
      customerId: normalizedCustomerId,
    });

    this.touch();
  }

  /**
   * Merges all items from an active source cart (same branch or empty) into
   * this active target cart and transitions the source cart to MERGED.
   */
  mergeFrom(sourceCart: Cart): void {
    if (!(sourceCart instanceof Cart)) {
      throw new TypeError('Source cart must be a Cart.');
    }

    if (sourceCart.id === this.id) {
      throw new InvalidCartDataError(
        CART_CODE.TARGET_CART_ID_INVALID,
        'A cart cannot be merged into itself.',
      );
    }

    this.assertActive();

    if (!sourceCart.isActive()) {
      sourceCart.throwStatusTransitionNotAllowed(CartStatus.MERGED);
    }

    if (
      sourceCart.hasItems() &&
      this._branchId !== null &&
      sourceCart.branchId !== this._branchId
    ) {
      throw new CartBranchMismatchDomainError(
        this._branchId,
        sourceCart.branchId!,
      );
    }

    // Pre-validate every quantity addition so an overflow leaves both carts untouched.
    for (const sourceItem of sourceCart.items) {
      const existingItem = this._items.find((item) =>
        item.isForBranchMenuItem(sourceItem.branchMenuItemId),
      );

      if (existingItem) {
        existingItem.quantity.add(CartQuantity.create(sourceItem.quantity));
      }
    }

    for (const sourceItem of sourceCart.items) {
      this.addItem({
        branchId: sourceCart.branchId!,
        branchMenuItemId: sourceItem.branchMenuItemId,
        quantity: sourceItem.quantity,
      });
    }

    sourceCart.markAsMerged(this.id);
  }

  // Lifecycle transitions

  markAsConverted(orderId: string): void {
    if (
      this._status === CartStatus.CONVERTED &&
      typeof orderId === 'string' &&
      this._convertedToOrderId === orderId.trim()
    ) {
      return;
    }

    if (!this.isActive()) {
      this.throwStatusTransitionNotAllowed(CartStatus.CONVERTED);
    }

    if (this.isEmpty()) {
      throw new CartCannotConvertEmptyDomainError();
    }

    const normalizedOrderId = Cart.normalizeRequiredText(
      orderId,
      CART_CODE.ORDER_ID_REQUIRED,
      'Order ID is required.',
    );

    this._status = CartStatus.CONVERTED;
    this._convertedToOrderId = normalizedOrderId;

    this.touchActivity();
  }

  markAsMerged(targetCartId: string): void {
    if (this._status === CartStatus.MERGED) {
      if (
        typeof targetCartId === 'string' &&
        this._mergedIntoCartId === targetCartId.trim()
      ) {
        return;
      }

      this.throwStatusTransitionNotAllowed(CartStatus.MERGED);
    }

    if (!this.isActive()) {
      this.throwStatusTransitionNotAllowed(CartStatus.MERGED);
    }

    const normalizedTargetId = this.normalizeTargetCartId(targetCartId);

    this._status = CartStatus.MERGED;
    this._mergedIntoCartId = normalizedTargetId;

    this.touch();
  }

  markAsReplaced(replacementCartId: string): void {
    if (this._status === CartStatus.REPLACED) {
      if (
        typeof replacementCartId === 'string' &&
        this._replacedByCartId === replacementCartId.trim()
      ) {
        return;
      }

      this.throwStatusTransitionNotAllowed(CartStatus.REPLACED);
    }

    if (!this.isActive()) {
      this.throwStatusTransitionNotAllowed(CartStatus.REPLACED);
    }

    const normalizedTargetId = this.normalizeTargetCartId(replacementCartId);

    this._status = CartStatus.REPLACED;
    this._replacedByCartId = normalizedTargetId;

    this.touch();
  }

  markAsExpired(): void {
    if (this._status === CartStatus.EXPIRED) {
      return;
    }

    if (
      this._status !== CartStatus.ACTIVE &&
      this._status !== CartStatus.ABANDONED
    ) {
      this.throwStatusTransitionNotAllowed(CartStatus.EXPIRED);
    }

    this._status = CartStatus.EXPIRED;

    this.touch();
  }

  markAsAbandoned(): void {
    if (this._status === CartStatus.ABANDONED) {
      return;
    }

    if (!this.isActive()) {
      this.throwStatusTransitionNotAllowed(CartStatus.ABANDONED);
    }

    this._status = CartStatus.ABANDONED;

    this.touch();
  }

  resume(): void {
    if (this._status === CartStatus.ACTIVE) {
      return;
    }

    if (this._status !== CartStatus.ABANDONED) {
      this.throwStatusTransitionNotAllowed(CartStatus.ACTIVE);
    }

    this._status = CartStatus.ACTIVE;

    this.touchActivity();
  }
}
