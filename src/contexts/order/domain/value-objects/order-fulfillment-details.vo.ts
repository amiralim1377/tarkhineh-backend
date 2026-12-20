import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_FULFILLMENT_TYPE,
  type OrderFulfillmentType,
} from '../types/order-fulfillment-type.type.js';
import { OrderCustomerContact } from './order-customer-contact.vo.js';
import { OrderDeliveryAddress } from './order-delivery-address.vo.js';
import { normalizeOptionalOrderText } from './order-validation.helper.js';

export interface OrderFulfillmentDetailsProps {
  readonly type: OrderFulfillmentType;
  readonly deliveryAddress?: OrderDeliveryAddress | null;
  readonly tableNumber?: string | null;
  readonly customerNote?: string | null;
  readonly contact: OrderCustomerContact;
}

export class OrderFulfillmentDetails {
  private constructor(
    private readonly props: {
      readonly type: OrderFulfillmentType;
      readonly deliveryAddress: OrderDeliveryAddress | null;
      readonly tableNumber: string | null;
      readonly customerNote: string | null;
      readonly contact: OrderCustomerContact;
    },
  ) {}

  static create(props: OrderFulfillmentDetailsProps): OrderFulfillmentDetails {
    if (!Object.values(ORDER_FULFILLMENT_TYPE).includes(props.type)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FULFILLMENT_TYPE_INVALID,
        `Unsupported order fulfillment type "${String(props.type)}".`,
      );
    }

    if (!(props.contact instanceof OrderCustomerContact)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        'Order customer contact must be an OrderCustomerContact instance.',
      );
    }

    const deliveryAddress = props.deliveryAddress ?? null;
    if (
      deliveryAddress !== null &&
      !(deliveryAddress instanceof OrderDeliveryAddress)
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.DELIVERY_ADDRESS_REQUIRED,
        'Delivery address must be an OrderDeliveryAddress instance or null.',
      );
    }

    const tableNumber = normalizeOptionalOrderText(
      props.tableNumber,
      'Table number',
      32,
    );
    const customerNote = normalizeOptionalOrderText(
      props.customerNote,
      'Customer note',
      500,
    );

    if (props.type === ORDER_FULFILLMENT_TYPE.DELIVERY) {
      if (deliveryAddress === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.DELIVERY_ADDRESS_REQUIRED,
          'Delivery orders require a delivery address.',
        );
      }

      if (tableNumber !== null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.TABLE_NUMBER_NOT_ALLOWED,
          'Delivery orders cannot specify a dine-in table number.',
        );
      }

      if (props.contact.name === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.DELIVERY_RECIPIENT_NAME_REQUIRED,
          'Delivery orders require a recipient name.',
        );
      }

      if (props.contact.phoneNumber === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.DELIVERY_PHONE_REQUIRED,
          'Delivery orders require a valid recipient phone number.',
        );
      }
    } else {
      if (deliveryAddress !== null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.DELIVERY_ADDRESS_NOT_ALLOWED,
          `Fulfillment type "${props.type}" cannot specify a delivery address.`,
        );
      }

      if (props.type === ORDER_FULFILLMENT_TYPE.PICKUP && tableNumber !== null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.TABLE_NUMBER_NOT_ALLOWED,
          'Pickup orders cannot specify a dine-in table number.',
        );
      }
    }

    return new OrderFulfillmentDetails({
      type: props.type,
      deliveryAddress,
      tableNumber,
      customerNote,
      contact: props.contact,
    });
  }

  get type(): OrderFulfillmentType {
    return this.props.type;
  }

  get deliveryAddress(): OrderDeliveryAddress | null {
    return this.props.deliveryAddress;
  }

  get tableNumber(): string | null {
    return this.props.tableNumber;
  }

  get customerNote(): string | null {
    return this.props.customerNote;
  }

  get contact(): OrderCustomerContact {
    return this.props.contact;
  }
}
