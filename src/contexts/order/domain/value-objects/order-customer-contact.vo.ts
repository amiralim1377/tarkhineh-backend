import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import { normalizeOptionalOrderText } from './order-validation.helper.js';

const E164_PHONE_REGEX = /^\+[1-9]\d{1,14}$/;

export interface OrderCustomerContactProps {
  readonly name?: string | null;
  readonly phoneNumber?: string | null;
}

export class OrderCustomerContact {
  private constructor(
    private readonly props: {
      readonly name: string | null;
      readonly phoneNumber: string | null;
    },
  ) {}

  static create(props: OrderCustomerContactProps): OrderCustomerContact {
    const name = normalizeOptionalOrderText(props.name, 'Contact name', 150);
    const rawPhone = normalizeOptionalOrderText(
      props.phoneNumber,
      'Contact phone number',
      20,
    );

    if (rawPhone !== null && !E164_PHONE_REGEX.test(rawPhone)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PHONE_NUMBER_INVALID,
        'Contact phone number must use international E.164 format.',
      );
    }

    return new OrderCustomerContact({
      name,
      phoneNumber: rawPhone,
    });
  }

  get name(): string | null {
    return this.props.name;
  }

  get phoneNumber(): string | null {
    return this.props.phoneNumber;
  }

  equals(other: OrderCustomerContact): boolean {
    return (
      other instanceof OrderCustomerContact &&
      this.props.name === other.props.name &&
      this.props.phoneNumber === other.props.phoneNumber
    );
  }
}
