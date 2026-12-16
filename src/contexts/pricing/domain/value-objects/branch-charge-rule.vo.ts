import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import {
  CHARGE_APPLICABILITY,
  type ChargeApplicability,
} from '../types/charge-applicability.type.js';
import { CHARGE_TYPE, type ChargeType } from '../types/charge-type.type.js';
import {
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../types/fulfillment-type.type.js';
import { AppliedCharge } from './applied-charge.vo.js';
import { Money } from './money.vo.js';

export interface BranchChargeRuleProps {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amount: Money;
  readonly applicability: ChargeApplicability;
  readonly taxable: boolean;
  readonly isEnabled: boolean;
}

export class BranchChargeRule {
  private constructor(private readonly props: BranchChargeRuleProps) {}

  static create(props: BranchChargeRuleProps): BranchChargeRule {
    const code = props.code?.trim();
    if (!code) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CHARGE_CODE_REQUIRED,
        'Branch charge rule code is required.',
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
        'Branch charge rule label is required.',
      );
    }

    if (!(props.amount instanceof Money)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Branch charge rule amount must be a Money instance.',
      );
    }

    if (!Object.values(CHARGE_APPLICABILITY).includes(props.applicability)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CHARGE_APPLICABILITY_INVALID,
        `Unsupported charge applicability "${String(props.applicability)}".`,
      );
    }

    return new BranchChargeRule({
      code,
      type: props.type,
      label,
      amount: props.amount,
      applicability: props.applicability,
      taxable: Boolean(props.taxable),
      isEnabled: Boolean(props.isEnabled),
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

  get applicability(): ChargeApplicability {
    return this.props.applicability;
  }

  get taxable(): boolean {
    return this.props.taxable;
  }

  get isEnabled(): boolean {
    return this.props.isEnabled;
  }

  appliesTo(fulfillmentType: FulfillmentType, hasOrderableItems: boolean): boolean {
    if (!this.props.isEnabled || !hasOrderableItems) {
      return false;
    }

    switch (this.props.applicability) {
      case CHARGE_APPLICABILITY.ALWAYS:
        return true;

      case CHARGE_APPLICABILITY.DELIVERY_ONLY:
        return fulfillmentType === FULFILLMENT_TYPE.DELIVERY;

      case CHARGE_APPLICABILITY.PICKUP_ONLY:
        return fulfillmentType === FULFILLMENT_TYPE.PICKUP;

      case CHARGE_APPLICABILITY.DINE_IN_ONLY:
        return fulfillmentType === FULFILLMENT_TYPE.DINE_IN;

      case CHARGE_APPLICABILITY.EXPLICIT_ONLY:
        return false;
    }
  }

  toAppliedCharge(): AppliedCharge {
    return AppliedCharge.create({
      code: this.props.code,
      type: this.props.type,
      label: this.props.label,
      amount: this.props.amount,
      taxable: this.props.taxable,
    });
  }
}
