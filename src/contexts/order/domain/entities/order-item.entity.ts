import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import { OrderItemPricing } from '../value-objects/order-item-pricing.vo.js';
import { OrderQuantity } from '../value-objects/order-quantity.vo.js';
import {
  assertSafeNonNegativeOrderInt,
  normalizeOptionalOrderText,
  normalizeRequiredOrderText,
} from '../value-objects/order-validation.helper.js';

export interface CreateOrderItemInput {
  readonly id?: UniqueId;
  readonly lineOrder: number;
  readonly branchMenuItemId: string;
  readonly menuItemId: string;
  readonly nameFa: string;
  readonly nameEn?: string | null;
  readonly imageId?: string | null;
  readonly quantity: OrderQuantity;
  readonly pricing: OrderItemPricing;
}

export class OrderItem extends Entity<UniqueId> {
  private readonly _lineOrder: number;
  private readonly _branchMenuItemId: string;
  private readonly _menuItemId: string;
  private readonly _nameFa: string;
  private readonly _nameEn: string | null;
  private readonly _imageId: string | null;
  private readonly _quantity: OrderQuantity;
  private readonly _pricing: OrderItemPricing;

  private constructor(
    id: UniqueId,
    props: {
      readonly lineOrder: number;
      readonly branchMenuItemId: string;
      readonly menuItemId: string;
      readonly nameFa: string;
      readonly nameEn: string | null;
      readonly imageId: string | null;
      readonly quantity: OrderQuantity;
      readonly pricing: OrderItemPricing;
    },
  ) {
    super(id);
    this._lineOrder = props.lineOrder;
    this._branchMenuItemId = props.branchMenuItemId;
    this._menuItemId = props.menuItemId;
    this._nameFa = props.nameFa;
    this._nameEn = props.nameEn;
    this._imageId = props.imageId;
    this._quantity = props.quantity;
    this._pricing = props.pricing;
  }

  static create(input: CreateOrderItemInput): OrderItem {
    const id = input.id ?? new UniqueId();
    if (!(id instanceof UniqueId)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ID_REQUIRED,
        'OrderItem ID must be a UniqueId instance.',
      );
    }

    const lineOrder = assertSafeNonNegativeOrderInt(
      input.lineOrder,
      'Order item lineOrder',
      ORDER_ERROR_CODE.LINE_ORDER_INVALID,
    );

    const branchMenuItemId = normalizeRequiredOrderText(
      input.branchMenuItemId,
      ORDER_ERROR_CODE.INVALID_DATA,
      'branchMenuItemId',
    );
    const menuItemId = normalizeRequiredOrderText(
      input.menuItemId,
      ORDER_ERROR_CODE.INVALID_DATA,
      'menuItemId',
    );
    const nameFa = normalizeRequiredOrderText(
      input.nameFa,
      ORDER_ERROR_CODE.INVALID_DATA,
      'Order item nameFa',
      200,
    );
    const nameEn = normalizeOptionalOrderText(
      input.nameEn,
      'Order item nameEn',
      200,
    );
    const imageId = normalizeOptionalOrderText(
      input.imageId,
      'Order item imageId',
      255,
    );

    if (!(input.quantity instanceof OrderQuantity)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.QUANTITY_INVALID,
        'OrderItem quantity must be an OrderQuantity instance.',
      );
    }

    if (!(input.pricing instanceof OrderItemPricing)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'OrderItem pricing must be an OrderItemPricing instance.',
      );
    }

    const expectedLineTotal =
      input.pricing.effectiveUnitPrice.toBigInt() * BigInt(input.quantity.value);
    if (input.pricing.lineTotal.toBigInt() !== expectedLineTotal) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        `OrderItem "${branchMenuItemId}" pricing lineTotal does not match effectiveUnitPrice * quantity.`,
      );
    }

    return new OrderItem(id, {
      lineOrder,
      branchMenuItemId,
      menuItemId,
      nameFa,
      nameEn,
      imageId,
      quantity: input.quantity,
      pricing: input.pricing,
    });
  }

  static reconstitute(
    input: CreateOrderItemInput & { readonly id: UniqueId },
  ): OrderItem {
    return OrderItem.create(input);
  }

  get id(): string {
    return this.getId().getValue();
  }

  get lineOrder(): number {
    return this._lineOrder;
  }

  get branchMenuItemId(): string {
    return this._branchMenuItemId;
  }

  get menuItemId(): string {
    return this._menuItemId;
  }

  get nameFa(): string {
    return this._nameFa;
  }

  get nameEn(): string | null {
    return this._nameEn;
  }

  get imageId(): string | null {
    return this._imageId;
  }

  get quantity(): OrderQuantity {
    return this._quantity;
  }

  get pricing(): OrderItemPricing {
    return this._pricing;
  }
}
