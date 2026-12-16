import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { CHARGE_TYPE, type ChargeType } from '../types/charge-type.type.js';
import { Money } from './money.vo.js';

export interface AppliedChargeProps {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amount: Money;
  readonly taxable: boolean;
}

export class AppliedCharge {
  private constructor(private readonly props: AppliedChargeProps) {}

  static create(props: AppliedChargeProps): AppliedCharge {
    const code = props.code?.trim();
    if (!code) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CHARGE_CODE_REQUIRED,
        'Charge code is required.',
      );
    }

    if (!Object.values(CHARGE_TYPE).includes(props.type)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CHARGE_TYPE_INVALID,
        `Unsupported charge type "${String(props.type)}".`,
      );
    }

    const label = props.label?.trim();
    if (!label) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CHARGE_LABEL_REQUIRED,
        'Charge label is required.',
      );
    }

    if (!(props.amount instanceof Money)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Charge amount must be a Money instance.',
      );
    }

    return new AppliedCharge({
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

  get type(): ChargeType {
    return this.props.type;
  }

  get label(): string {
    return this.props.label;
  }

  get amount(): Money {
    return this.props.amount;
  }

  get taxable(): boolean {
    return this.props.taxable;
  }
}
