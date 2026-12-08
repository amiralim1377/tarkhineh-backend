import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { CartQuantity } from '../value-objects/cart-quantity.vo.js';
import {
  InvalidCartDataError,
  CART_CODE,
  type CartDataErrorCode,
} from '../errors/invalid-cart-data.error.js';
import { CartItemQuantityDecreaseExceedsCurrentDomainError } from '../errors/cart-item-quantity-decrease-exceeds-current.error.js';

export interface CartItemProps {
  readonly id: UniqueId;
  readonly branchMenuItemId: string;
  readonly quantity: CartQuantity;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateCartItemInput {
  readonly id?: string;
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface ReconstituteCartItemInput {
  readonly id: string;
  readonly branchMenuItemId: string;
  readonly quantity: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class CartItem extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _branchMenuItemId: string;
  private _quantity: CartQuantity;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: CartItemProps) {
    super(props.id);

    this._id = props.id;
    this._branchMenuItemId = props.branchMenuItemId;
    this._quantity = props.quantity;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  // Factory methods

  static create(input: CreateCartItemInput): CartItem {
    const now = new Date();

    const props: CartItemProps = {
      id: this.createId(input.id),
      branchMenuItemId: this.normalizeRequiredText(
        input.branchMenuItemId,
        CART_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
        'Branch menu item ID is required.',
      ),
      quantity: CartQuantity.create(input.quantity),
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    return new CartItem(props);
  }

  static reconstitute(input: ReconstituteCartItemInput): CartItem {
    const props: CartItemProps = {
      id: this.requireId(input.id),
      branchMenuItemId: this.normalizeRequiredText(
        input.branchMenuItemId,
        CART_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
        'Branch menu item ID is required.',
      ),
      quantity: CartQuantity.create(input.quantity),
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);

    return new CartItem(props);
  }

  // ID management

  private static createId(id?: string): UniqueId {
    if (id === undefined) {
      return new UniqueId();
    }

    return this.requireId(id);
  }

  private static requireId(id: string): UniqueId {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new InvalidCartDataError(
        CART_CODE.ID_REQUIRED,
        'Cart item ID is required.',
      );
    }

    return new UniqueId(id.trim());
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

  // Validation

  private static validate(props: CartItemProps): void {
    if (!(props.quantity instanceof CartQuantity)) {
      throw new TypeError('Cart item quantity must be a CartQuantity.');
    }

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidCartDataError(
        CART_CODE.TIMESTAMPS_INVALID,
        'Cart item timestamps are invalid.',
      );
    }
  }

  private touch(): void {
    this._updatedAt = new Date();
  }

  // Getters

  get id(): string {
    return this._id.getValue();
  }

  get branchMenuItemId(): string {
    return this._branchMenuItemId;
  }

  get quantity(): CartQuantity {
    return this._quantity;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt);
  }

  // Identity checks

  isForBranchMenuItem(branchMenuItemId: string): boolean {
    const normalizedId = branchMenuItemId.trim();

    return normalizedId.length > 0 && this._branchMenuItemId === normalizedId;
  }

  // Domain behaviors

  changeQuantity(quantity: number): void {
    const newQuantity = CartQuantity.create(quantity);

    if (this._quantity.equals(newQuantity)) {
      return;
    }

    this._quantity = newQuantity;
    this.touch();
  }

  increaseQuantity(amount: number = 1): void {
    const increment = CartQuantity.create(amount);
    const newQuantity = this._quantity.add(increment);

    this.changeQuantity(newQuantity.getValue());
  }

  decreaseQuantity(amount: number = 1): void {
    const decrement = CartQuantity.create(amount);

    const currentQuantity = this._quantity.getValue();
    const newQuantity = currentQuantity - decrement.getValue();

    if (newQuantity <= 0) {
      throw new CartItemQuantityDecreaseExceedsCurrentDomainError(
        currentQuantity,
        decrement.getValue(),
      );
    }

    this.changeQuantity(newQuantity);
  }
}
