import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  DISCOUNT_TARGET_REFERENCE_TYPE,
  type DiscountTargetReferenceType,
} from '../types/discount-target-reference-type.type.js';
import {
  DISCOUNT_TARGET_TYPE,
  type DiscountTargetType,
} from '../types/discount-target-type.type.js';
import type { ExecutionScope } from './execution-scope.vo.js';

export interface DiscountTargetReference {
  readonly referenceType: DiscountTargetReferenceType;
  readonly referenceId: string;
}

export interface CreateDiscountTargetInput {
  readonly targetType: DiscountTargetType;
  readonly references?: readonly DiscountTargetReference[];
}

export class DiscountTarget {
  private constructor(
    private readonly _targetType: DiscountTargetType,
    private readonly _references: readonly DiscountTargetReference[],
  ) {}

  static create(input: CreateDiscountTargetInput): DiscountTarget {
    if (!Object.values(DISCOUNT_TARGET_TYPE).includes(input.targetType)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DISCOUNT_TARGET_INVALID,
        `Unsupported discount target type "${String(input.targetType)}".`,
      );
    }

    const rawRefs = input.references ?? [];
    if (!Array.isArray(rawRefs)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DISCOUNT_TARGET_INVALID,
        'Discount target references must be an array.',
      );
    }

    if (input.targetType === DISCOUNT_TARGET_TYPE.ORDER) {
      if (rawRefs.length > 0) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.DISCOUNT_TARGET_REFERENCES_FORBIDDEN,
          'ORDER discount target must not specify product or category references.',
        );
      }

      return new DiscountTarget(DISCOUNT_TARGET_TYPE.ORDER, Object.freeze([]));
    }

    if (rawRefs.length === 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DISCOUNT_TARGET_REFERENCES_REQUIRED,
        `${input.targetType} discount target requires at least one reference.`,
      );
    }

    const allowedReferenceTypes: readonly DiscountTargetReferenceType[] =
      input.targetType === DISCOUNT_TARGET_TYPE.PRODUCT
        ? [
            DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_ITEM,
            DISCOUNT_TARGET_REFERENCE_TYPE.MENU_ITEM,
          ]
        : [
            DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_CATEGORY,
            DISCOUNT_TARGET_REFERENCE_TYPE.MENU_CATEGORY,
          ];

    const normalized: DiscountTargetReference[] = [];
    const seen = new Set<string>();

    for (const ref of rawRefs) {
      if (
        !ref ||
        !allowedReferenceTypes.includes(ref.referenceType) ||
        typeof ref.referenceId !== 'string' ||
        ref.referenceId.trim().length === 0
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.DISCOUNT_TARGET_INVALID,
          `Invalid target reference for ${input.targetType} discount target.`,
        );
      }

      const trimmedId = ref.referenceId.trim();
      const key = `${ref.referenceType}:${trimmedId}`;
      if (!seen.has(key)) {
        seen.add(key);
        normalized.push(
          Object.freeze({
            referenceType: ref.referenceType,
            referenceId: trimmedId,
          }),
        );
      }
    }

    normalized.sort((a, b) => {
      if (a.referenceType !== b.referenceType) {
        return a.referenceType.localeCompare(b.referenceType);
      }
      return a.referenceId.localeCompare(b.referenceId);
    });

    return new DiscountTarget(input.targetType, Object.freeze(normalized));
  }

  get targetType(): DiscountTargetType {
    return this._targetType;
  }

  get references(): readonly DiscountTargetReference[] {
    return this._references;
  }

  assertCompatibleWithScope(scope: ExecutionScope): void {
    if (!scope.isAllOrganizationBranches()) {
      return;
    }

    const hasBranchSpecificReference = this._references.some(
      (ref) =>
        ref.referenceType === DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_ITEM ||
        ref.referenceType ===
          DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_CATEGORY,
    );

    if (hasBranchSpecificReference) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DISCOUNT_TARGET_SCOPE_INCOMPATIBLE,
        'Branch-specific menu references (BRANCH_MENU_ITEM / BRANCH_MENU_CATEGORY) cannot be used with ALL_ORGANIZATION_BRANCHES scope.',
      );
    }
  }

  getBranchMenuItemIds(): readonly string[] {
    return this._references
      .filter(
        (ref) =>
          ref.referenceType === DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_ITEM,
      )
      .map((ref) => ref.referenceId);
  }

  getMenuItemIds(): readonly string[] {
    return this._references
      .filter(
        (ref) => ref.referenceType === DISCOUNT_TARGET_REFERENCE_TYPE.MENU_ITEM,
      )
      .map((ref) => ref.referenceId);
  }

  getBranchMenuCategoryIds(): readonly string[] {
    return this._references
      .filter(
        (ref) =>
          ref.referenceType ===
          DISCOUNT_TARGET_REFERENCE_TYPE.BRANCH_MENU_CATEGORY,
      )
      .map((ref) => ref.referenceId);
  }

  getMenuCategoryIds(): readonly string[] {
    return this._references
      .filter(
        (ref) =>
          ref.referenceType === DISCOUNT_TARGET_REFERENCE_TYPE.MENU_CATEGORY,
      )
      .map((ref) => ref.referenceId);
  }
}
