import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_CHARGE_TYPE,
  type OrderChargeType,
} from '../types/order-pricing-snapshot.type.js';
import { OrderMoney } from './order-money.vo.js';
import { normalizeRequiredOrderText } from './order-validation.helper.js';

export interface OrderAppliedChargeProps {
  readonly code: string;
  readonly type: OrderChargeType;
  readonly label: string;
  readonly amount: OrderMoney;
  readonly taxable: boolean;
}

export class OrderAppliedCharge {
  private constructor(
    private readonly props: {
      readonly code: string;
      readonly type: OrderChargeType;
      readonly label: string;
      readonly amount: OrderMoney;
      readonly taxable: boolean;
    },
  ) {}

  static create(props: OrderAppliedChargeProps): OrderAppliedCharge {
    const code = normalizeRequiredOrderText(
      props.code,
      ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
      'Charge code',
      100,
    );

    if (!Object.values(ORDER_CHARGE_TYPE).includes(props.type)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Unsupported order charge type "${String(props.type)}".`,
      );
    }

    const label = normalizeRequiredOrderText(
      props.label,
      ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
      'Charge label',
      200,
    );

    if (!(props.amount instanceof OrderMoney)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        'Order charge amount must be an OrderMoney instance.',
      );
    }

    return new OrderAppliedCharge({
      code,
      type: props.type,
      label,
      amount: props.amount,
      taxable: Boolean(props.taxable),
    });
  }

  get code(): string {
    return this.props.code;
  }

  get type(): OrderChargeType {
    return this.props.type;
  }

  get label(): string {
    return this.props.label;
  }

  get amount(): OrderMoney {
    return this.props.amount;
  }

  get taxable(): boolean {
    return this.props.taxable;
  }
}
