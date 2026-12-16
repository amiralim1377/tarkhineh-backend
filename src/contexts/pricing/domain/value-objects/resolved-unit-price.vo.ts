import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { PRICE_SOURCE, type PriceSource } from '../types/price-source.type.js';
import { UnitPrice } from './unit-price.vo.js';

export interface ResolvedUnitPriceProps {
  readonly basePrice: UnitPrice;
  readonly branchOverridePrice: UnitPrice | null;
  readonly effectivePrice: UnitPrice;
  readonly source: PriceSource;
}

export class ResolvedUnitPrice {
  private constructor(private readonly props: ResolvedUnitPriceProps) {}

  static create(props: ResolvedUnitPriceProps): ResolvedUnitPrice {
    if (!(props.basePrice instanceof UnitPrice)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.UNIT_PRICE_INVALID,
        'Base price must be a UnitPrice.',
      );
    }

    if (
      props.branchOverridePrice !== null &&
      !(props.branchOverridePrice instanceof UnitPrice)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.UNIT_PRICE_INVALID,
        'Branch override price must be a UnitPrice or null.',
      );
    }

    if (!(props.effectivePrice instanceof UnitPrice)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.UNIT_PRICE_INVALID,
        'Effective price must be a UnitPrice.',
      );
    }

    const expectedSource =
      props.branchOverridePrice !== null
        ? PRICE_SOURCE.BRANCH_OVERRIDE
        : PRICE_SOURCE.BASE_PRICE;

    if (props.source !== expectedSource) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        `Resolved price source must be "${expectedSource}".`,
      );
    }

    const expectedEffective = props.branchOverridePrice ?? props.basePrice;

    if (!props.effectivePrice.equals(expectedEffective)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'Resolved effective price does not match base/override precedence.',
      );
    }

    return new ResolvedUnitPrice({
      basePrice: props.basePrice,
      branchOverridePrice: props.branchOverridePrice,
      effectivePrice: props.effectivePrice,
      source: props.source,
    });
  }

  get basePrice(): UnitPrice {
    return this.props.basePrice;
  }

  get branchOverridePrice(): UnitPrice | null {
    return this.props.branchOverridePrice;
  }

  get effectivePrice(): UnitPrice {
    return this.props.effectivePrice;
  }

  get source(): PriceSource {
    return this.props.source;
  }
}
