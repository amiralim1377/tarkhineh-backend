import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  normalizeOptionalOrderText,
  normalizeRequiredOrderText,
} from './order-validation.helper.js';

export interface OrderDeliveryAddressProps {
  readonly addressLine: string;
  readonly city?: string | null;
  readonly postalCode?: string | null;
  readonly unit?: string | null;
  readonly deliveryNotes?: string | null;
}

export class OrderDeliveryAddress {
  private constructor(
    private readonly props: {
      readonly addressLine: string;
      readonly city: string | null;
      readonly postalCode: string | null;
      readonly unit: string | null;
      readonly deliveryNotes: string | null;
    },
  ) {}

  static create(props: OrderDeliveryAddressProps): OrderDeliveryAddress {
    return new OrderDeliveryAddress({
      addressLine: normalizeRequiredOrderText(
        props.addressLine,
        ORDER_ERROR_CODE.DELIVERY_ADDRESS_REQUIRED,
        'Delivery address line',
        500,
      ),
      city: normalizeOptionalOrderText(props.city, 'Delivery city', 100),
      postalCode: normalizeOptionalOrderText(
        props.postalCode,
        'Delivery postal code',
        32,
      ),
      unit: normalizeOptionalOrderText(props.unit, 'Delivery unit', 64),
      deliveryNotes: normalizeOptionalOrderText(
        props.deliveryNotes,
        'Delivery notes',
        500,
      ),
    });
  }

  get addressLine(): string {
    return this.props.addressLine;
  }

  get city(): string | null {
    return this.props.city;
  }

  get postalCode(): string | null {
    return this.props.postalCode;
  }

  get unit(): string | null {
    return this.props.unit;
  }

  get deliveryNotes(): string | null {
    return this.props.deliveryNotes;
  }

  equals(other: OrderDeliveryAddress): boolean {
    return (
      other instanceof OrderDeliveryAddress &&
      this.props.addressLine === other.props.addressLine &&
      this.props.city === other.props.city &&
      this.props.postalCode === other.props.postalCode &&
      this.props.unit === other.props.unit &&
      this.props.deliveryNotes === other.props.deliveryNotes
    );
  }
}
