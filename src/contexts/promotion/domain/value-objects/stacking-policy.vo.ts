import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  STACKING_MODE,
  type StackingMode,
} from '../types/stacking-mode.type.js';

export const MIN_PROMOTION_PRIORITY = 0;
export const MAX_PROMOTION_PRIORITY = 100_000;
const EXCLUSIVITY_GROUP_PATTERN = /^[a-z0-9_-]{2,64}$/;

export interface CreateStackingPolicyInput {
  readonly priority?: number;
  readonly stackingMode: StackingMode;
  readonly exclusivityGroup?: string | null;
}

export class StackingPolicy {
  private constructor(
    private readonly _priority: number,
    private readonly _stackingMode: StackingMode,
    private readonly _exclusivityGroup: string | null,
  ) {}

  static create(input: CreateStackingPolicyInput): StackingPolicy {
    const priority = input.priority ?? 0;

    if (
      !Number.isSafeInteger(priority) ||
      priority < MIN_PROMOTION_PRIORITY ||
      priority > MAX_PROMOTION_PRIORITY
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PRIORITY_INVALID,
        `Promotion priority must be an integer between ${MIN_PROMOTION_PRIORITY} and ${MAX_PROMOTION_PRIORITY}.`,
      );
    }

    if (!Object.values(STACKING_MODE).includes(input.stackingMode)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.STACKING_POLICY_INVALID,
        `Unsupported stacking mode "${String(input.stackingMode)}".`,
      );
    }

    const normalizedGroup =
      input.exclusivityGroup === null || input.exclusivityGroup === undefined
        ? null
        : input.exclusivityGroup.trim().toLowerCase() || null;

    if (input.stackingMode === STACKING_MODE.EXCLUSIVE_IN_GROUP) {
      if (!normalizedGroup || !EXCLUSIVITY_GROUP_PATTERN.test(normalizedGroup)) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.EXCLUSIVITY_GROUP_REQUIRED,
          'EXCLUSIVE_IN_GROUP stacking mode requires an exclusivityGroup matching ^[a-z0-9_-]{2,64}$.',
        );
      }

      return new StackingPolicy(
        priority,
        STACKING_MODE.EXCLUSIVE_IN_GROUP,
        normalizedGroup,
      );
    }

    if (normalizedGroup !== null) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.EXCLUSIVITY_GROUP_FORBIDDEN,
        `Stacking mode "${input.stackingMode}" must not specify an exclusivityGroup.`,
      );
    }

    return new StackingPolicy(priority, input.stackingMode, null);
  }

  get priority(): number {
    return this._priority;
  }

  get stackingMode(): StackingMode {
    return this._stackingMode;
  }

  get exclusivityGroup(): string | null {
    return this._exclusivityGroup;
  }
}
