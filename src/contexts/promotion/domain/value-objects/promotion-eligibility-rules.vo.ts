import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  PROMOTION_FULFILLMENT_TYPE,
  type PromotionFulfillmentType,
} from '../types/fulfillment-channel.type.js';
import { MonetaryAmount } from './monetary-amount.vo.js';

const CONCRETE_FULFILLMENT_TYPES: readonly PromotionFulfillmentType[] = [
  PROMOTION_FULFILLMENT_TYPE.DELIVERY,
  PROMOTION_FULFILLMENT_TYPE.PICKUP,
  PROMOTION_FULFILLMENT_TYPE.DINE_IN,
];

export interface CreatePromotionEligibilityRulesInput {
  readonly minOrderSubtotalInToman?: number | null;
  readonly minEligibleQuantity?: number | null;
  readonly allowedFulfillmentTypes?: readonly PromotionFulfillmentType[] | null;
}

export class PromotionEligibilityRules {
  private constructor(
    private readonly _minOrderSubtotal: MonetaryAmount | null,
    private readonly _minEligibleQuantity: number | null,
    private readonly _allowedFulfillmentTypes:
      | readonly PromotionFulfillmentType[]
      | null,
  ) {}

  static create(
    input: CreatePromotionEligibilityRulesInput = {},
  ): PromotionEligibilityRules {
    const minOrderSubtotal =
      input.minOrderSubtotalInToman === null ||
      input.minOrderSubtotalInToman === undefined
        ? null
        : MonetaryAmount.fromPositiveToman(input.minOrderSubtotalInToman);

    let minEligibleQuantity: number | null = null;
    if (
      input.minEligibleQuantity !== null &&
      input.minEligibleQuantity !== undefined
    ) {
      if (
        !Number.isSafeInteger(input.minEligibleQuantity) ||
        input.minEligibleQuantity <= 0
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.ELIGIBILITY_RULES_INVALID,
          'Minimum eligible quantity must be a positive safe integer.',
        );
      }
      minEligibleQuantity = input.minEligibleQuantity;
    }

    let allowedFulfillmentTypes: readonly PromotionFulfillmentType[] | null =
      null;
    if (
      input.allowedFulfillmentTypes !== null &&
      input.allowedFulfillmentTypes !== undefined
    ) {
      if (
        !Array.isArray(input.allowedFulfillmentTypes) ||
        input.allowedFulfillmentTypes.length === 0
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.ELIGIBILITY_RULES_INVALID,
          'allowedFulfillmentTypes must be null or a non-empty array of concrete fulfillment types.',
        );
      }

      const unique: PromotionFulfillmentType[] = [];
      const seen = new Set<PromotionFulfillmentType>();
      for (const ft of input.allowedFulfillmentTypes) {
        if (!CONCRETE_FULFILLMENT_TYPES.includes(ft)) {
          throw new InvalidPromotionDataError(
            PROMOTION_ERROR_CODE.ELIGIBILITY_RULES_INVALID,
            `Unsupported fulfillment restriction "${String(ft)}". Only DELIVERY, PICKUP, and DINE_IN are allowed.`,
          );
        }
        if (!seen.has(ft)) {
          seen.add(ft);
          unique.push(ft);
        }
      }
      unique.sort();
      allowedFulfillmentTypes = Object.freeze(unique);
    }

    return new PromotionEligibilityRules(
      minOrderSubtotal,
      minEligibleQuantity,
      allowedFulfillmentTypes,
    );
  }

  get minOrderSubtotal(): MonetaryAmount | null {
    return this._minOrderSubtotal;
  }

  get minEligibleQuantity(): number | null {
    return this._minEligibleQuantity;
  }

  get allowedFulfillmentTypes(): readonly PromotionFulfillmentType[] | null {
    return this._allowedFulfillmentTypes;
  }

  supportsFulfillmentType(fulfillmentType: PromotionFulfillmentType): boolean {
    if (this._allowedFulfillmentTypes === null) {
      return true;
    }

    return this._allowedFulfillmentTypes.includes(fulfillmentType);
  }

  satisfiesMinSubtotal(itemsSubtotalInToman: number): boolean {
    if (this._minOrderSubtotal === null) {
      return true;
    }

    return itemsSubtotalInToman >= this._minOrderSubtotal.amountInToman;
  }

  satisfiesMinEligibleQuantity(eligibleQuantity: number): boolean {
    if (this._minEligibleQuantity === null) {
      return true;
    }

    return eligibleQuantity >= this._minEligibleQuantity;
  }
}
