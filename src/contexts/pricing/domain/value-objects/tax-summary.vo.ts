import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { RoundingPolicy } from '../policies/rounding.policy.js';
import type { RoundingMode } from '../types/rounding-mode.type.js';
import {
  TAX_CALCULATION_BASIS,
  type TaxCalculationBasis,
} from '../types/tax-calculation-basis.type.js';
import { Money } from './money.vo.js';
import { TaxRate } from './tax-rate.vo.js';

export interface TaxSummaryProps {
  readonly taxRate: TaxRate;
  readonly basis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly taxableAmount: Money;
  readonly taxAmount: Money;
}

export class TaxSummary {
  private constructor(private readonly props: TaxSummaryProps) {}

  static create(props: TaxSummaryProps): TaxSummary {
    if (!(props.taxRate instanceof TaxRate)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TAX_RATE_INVALID,
        'Tax rate must be a TaxRate instance.',
      );
    }

    if (!Object.values(TAX_CALCULATION_BASIS).includes(props.basis)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TAX_CALCULATION_BASIS_INVALID,
        `Unsupported tax calculation basis "${String(props.basis)}".`,
      );
    }

    RoundingPolicy.assertValidMode(props.roundingMode);

    if (
      !(props.taxableAmount instanceof Money) ||
      !(props.taxAmount instanceof Money)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'Taxable amount and tax amount must be Money instances.',
      );
    }

    const expectedTax = props.taxRate.calculateTaxAmount(
      props.taxableAmount,
      props.roundingMode,
    );

    if (!props.taxAmount.equals(expectedTax)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Tax amount does not match tax rate, taxable amount, and rounding mode.',
      );
    }

    return new TaxSummary({
      taxRate: props.taxRate,
      basis: props.basis,
      roundingMode: props.roundingMode,
      taxableAmount: props.taxableAmount,
      taxAmount: props.taxAmount,
    });
  }

  get taxRate(): TaxRate {
    return this.props.taxRate;
  }

  get basis(): TaxCalculationBasis {
    return this.props.basis;
  }

  get roundingMode(): RoundingMode {
    return this.props.roundingMode;
  }

  get taxableAmount(): Money {
    return this.props.taxableAmount;
  }

  get taxAmount(): Money {
    return this.props.taxAmount;
  }
}
