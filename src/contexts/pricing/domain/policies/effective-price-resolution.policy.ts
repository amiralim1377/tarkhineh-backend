import { PRICE_SOURCE } from '../types/price-source.type.js';
import { ResolvedUnitPrice } from '../value-objects/resolved-unit-price.vo.js';
import { UnitPrice } from '../value-objects/unit-price.vo.js';

export interface ResolveEffectivePriceInput {
  readonly basePriceInToman: number;
  readonly priceOverrideInToman: number | null;
}

/**
 * Authoritative rule for resolving effective unit price from Menu base and branch override prices.
 */
export class EffectivePriceResolutionPolicy {
  static resolve(input: ResolveEffectivePriceInput): ResolvedUnitPrice {
    const basePrice = UnitPrice.create(input.basePriceInToman);
    const branchOverridePrice =
      input.priceOverrideInToman === null
        ? null
        : UnitPrice.create(input.priceOverrideInToman);

    if (branchOverridePrice !== null) {
      return ResolvedUnitPrice.create({
        basePrice,
        branchOverridePrice,
        effectivePrice: branchOverridePrice,
        source: PRICE_SOURCE.BRANCH_OVERRIDE,
      });
    }

    return ResolvedUnitPrice.create({
      basePrice,
      branchOverridePrice: null,
      effectivePrice: basePrice,
      source: PRICE_SOURCE.BASE_PRICE,
    });
  }
}
