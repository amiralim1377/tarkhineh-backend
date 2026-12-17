import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  DISCOUNT_EFFECT_TYPE,
  type DiscountEffectType,
} from '../types/discount-effect-type.type.js';
import {
  DISCOUNT_TARGET_TYPE,
  type DiscountTargetType,
} from '../types/discount-target-type.type.js';
import {
  FIXED_DISCOUNT_APPLICATION_BASIS,
  type FixedDiscountApplicationBasis,
} from '../types/fixed-discount-application-basis.type.js';
import { MonetaryAmount } from './monetary-amount.vo.js';

export const MIN_DISCOUNT_PERCENTAGE_BPS = 1;
export const MAX_DISCOUNT_PERCENTAGE_BPS = 10_000;

export interface CreateDiscountEffectInput {
  readonly effectType: DiscountEffectType;
  readonly percentageBps?: number | null;
  readonly fixedAmountInToman?: number | null;
  readonly applicationBasis?: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman?: number | null;
}

export class DiscountEffect {
  private constructor(
    private readonly _effectType: DiscountEffectType,
    private readonly _percentageBps: number | null,
    private readonly _fixedAmount: MonetaryAmount | null,
    private readonly _applicationBasis: FixedDiscountApplicationBasis | null,
    private readonly _maxDiscountAmount: MonetaryAmount | null,
  ) {}

  static create(input: CreateDiscountEffectInput): DiscountEffect {
    if (!Object.values(DISCOUNT_EFFECT_TYPE).includes(input.effectType)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DISCOUNT_EFFECT_INVALID,
        `Unsupported discount effect type "${String(input.effectType)}".`,
      );
    }

    const maxDiscountAmount =
      input.maxDiscountAmountInToman === null ||
      input.maxDiscountAmountInToman === undefined
        ? null
        : MonetaryAmount.fromPositiveToman(input.maxDiscountAmountInToman);

    if (input.effectType === DISCOUNT_EFFECT_TYPE.PERCENTAGE) {
      if (
        input.fixedAmountInToman !== null &&
        input.fixedAmountInToman !== undefined
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.DISCOUNT_EFFECT_INVALID,
          'PERCENTAGE discount effect must not specify fixedAmountInToman.',
        );
      }

      if (
        input.applicationBasis !== null &&
        input.applicationBasis !== undefined
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.APPLICATION_BASIS_INVALID,
          'PERCENTAGE discount effect must not specify applicationBasis.',
        );
      }

      if (
        typeof input.percentageBps !== 'number' ||
        !Number.isSafeInteger(input.percentageBps) ||
        input.percentageBps < MIN_DISCOUNT_PERCENTAGE_BPS ||
        input.percentageBps > MAX_DISCOUNT_PERCENTAGE_BPS
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.PERCENTAGE_BPS_INVALID,
          'Percentage discount in basis points must be an integer between 1 and 10000.',
        );
      }

      return new DiscountEffect(
        DISCOUNT_EFFECT_TYPE.PERCENTAGE,
        input.percentageBps,
        null,
        null,
        maxDiscountAmount,
      );
    }

    // FIXED_AMOUNT
    if (input.percentageBps !== null && input.percentageBps !== undefined) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DISCOUNT_EFFECT_INVALID,
        'FIXED_AMOUNT discount effect must not specify percentageBps.',
      );
    }

    if (
      input.fixedAmountInToman === null ||
      input.fixedAmountInToman === undefined
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.MONETARY_AMOUNT_INVALID,
        'FIXED_AMOUNT discount effect requires a positive fixedAmountInToman.',
      );
    }

    const fixedAmount = MonetaryAmount.fromPositiveToman(
      input.fixedAmountInToman,
    );

    if (
      !input.applicationBasis ||
      !Object.values(FIXED_DISCOUNT_APPLICATION_BASIS).includes(
        input.applicationBasis,
      )
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.APPLICATION_BASIS_INVALID,
        'FIXED_AMOUNT discount effect requires a valid applicationBasis.',
      );
    }

    return new DiscountEffect(
      DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT,
      null,
      fixedAmount,
      input.applicationBasis,
      maxDiscountAmount,
    );
  }

  get effectType(): DiscountEffectType {
    return this._effectType;
  }

  get percentageBps(): number | null {
    return this._percentageBps;
  }

  get fixedAmount(): MonetaryAmount | null {
    return this._fixedAmount;
  }

  get applicationBasis(): FixedDiscountApplicationBasis | null {
    return this._applicationBasis;
  }

  get maxDiscountAmount(): MonetaryAmount | null {
    return this._maxDiscountAmount;
  }

  assertCompatibleWithTarget(targetType: DiscountTargetType): void {
    if (
      this._effectType === DISCOUNT_EFFECT_TYPE.FIXED_AMOUNT &&
      targetType === DISCOUNT_TARGET_TYPE.ORDER &&
      this._applicationBasis !== FIXED_DISCOUNT_APPLICATION_BASIS.ONCE_PER_ORDER
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.APPLICATION_BASIS_INVALID,
        'ORDER target with FIXED_AMOUNT effect must use ONCE_PER_ORDER application basis.',
      );
    }
  }
}
