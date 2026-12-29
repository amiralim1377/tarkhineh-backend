import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  EXECUTION_SCOPE_TYPE,
  type ExecutionScopeType,
} from '../types/execution-scope-type.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../types/owner-type.type.js';

export interface CreateExecutionScopeInput {
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
}

export class ExecutionScope {
  private constructor(
    private readonly _scopeType: ExecutionScopeType,
    private readonly _selectedBranchIds: readonly string[],
  ) {}

  static create(input: CreateExecutionScopeInput): ExecutionScope {
    if (!Object.values(PROMOTION_OWNER_TYPE).includes(input.ownerType)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.OWNER_TYPE_INVALID,
        `Unsupported owner type "${String(input.ownerType)}".`,
      );
    }

    if (!Object.values(EXECUTION_SCOPE_TYPE).includes(input.scopeType)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.EXECUTION_SCOPE_INVALID,
        `Unsupported execution scope "${String(input.scopeType)}".`,
      );
    }

    const normalizedOwnerBranchId = input.ownerBranchId?.trim() || null;

    const rawBranchIds = input.selectedBranchIds ?? [];

    if (!Array.isArray(rawBranchIds)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.EXECUTION_SCOPE_INVALID,
        'Selected branch IDs must be an array.',
      );
    }

    const normalizedBranchIds: string[] = [];

    const seen = new Set<string>();

    for (const rawId of rawBranchIds) {
      if (typeof rawId !== 'string' || rawId.trim().length === 0) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.SELECTED_BRANCHES_REQUIRED,
          'Selected branch IDs must be non-empty strings.',
        );
      }

      const trimmed = rawId.trim();
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        normalizedBranchIds.push(trimmed);
      }
    }

    if (input.ownerType === PROMOTION_OWNER_TYPE.BRANCH) {
      if (!normalizedOwnerBranchId) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.OWNER_BRANCH_ID_REQUIRED,
          'Owner branch ID is required for branch-owned resources.',
        );
      }

      if (input.scopeType === EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.BRANCH_SCOPE_ESCALATION_FORBIDDEN,
          'Branch-owned resources cannot target all organization branches.',
        );
      }

      if (
        normalizedBranchIds.length > 0 &&
        (normalizedBranchIds.length !== 1 ||
          normalizedBranchIds[0] !== normalizedOwnerBranchId)
      ) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.BRANCH_SCOPE_ESCALATION_FORBIDDEN,
          'Branch-owned resources can only execute on their owning branch.',
        );
      }

      return new ExecutionScope(
        EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
        Object.freeze([normalizedOwnerBranchId]),
      );
    }

    // ORGANIZATION-owned
    if (normalizedOwnerBranchId !== null) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.OWNER_BRANCH_ID_FORBIDDEN,
        'Organization-owned resources must not have an owner branch ID.',
      );
    }

    if (input.scopeType === EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES) {
      if (normalizedBranchIds.length > 0) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.SELECTED_BRANCHES_FORBIDDEN,
          'ALL_ORGANIZATION_BRANCHES scope must not specify selectedBranchIds.',
        );
      }

      return new ExecutionScope(
        EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        Object.freeze([]),
      );
    }

    if (normalizedBranchIds.length === 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.SELECTED_BRANCHES_REQUIRED,
        'SELECTED_BRANCHES scope requires at least one branch ID.',
      );
    }

    return new ExecutionScope(
      EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      Object.freeze([...normalizedBranchIds].sort()),
    );
  }

  get scopeType(): ExecutionScopeType {
    return this._scopeType;
  }

  get selectedBranchIds(): readonly string[] {
    return this._selectedBranchIds;
  }

  isAllOrganizationBranches(): boolean {
    return this._scopeType === EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES;
  }

  isSelectedBranches(): boolean {
    return this._scopeType === EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES;
  }

  coversBranch(branchId: string): boolean {
    const normalized = branchId?.trim();
    if (!normalized) {
      return false;
    }

    if (this._scopeType === EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES) {
      return true;
    }

    return this._selectedBranchIds.includes(normalized);
  }

  isSubsetOf(parent: ExecutionScope): boolean {
    if (parent._scopeType === EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES) {
      return true;
    }

    if (this._scopeType === EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES) {
      return false;
    }

    const parentSet = new Set(parent._selectedBranchIds);
    return this._selectedBranchIds.every((id) => parentSet.has(id));
  }

  equals(other: ExecutionScope): boolean {
    if (!(other instanceof ExecutionScope)) {
      return false;
    }

    if (this._scopeType !== other._scopeType) {
      return false;
    }

    if (this._selectedBranchIds.length !== other._selectedBranchIds.length) {
      return false;
    }

    return this._selectedBranchIds.every(
      (id, idx) => id === other._selectedBranchIds[idx],
    );
  }
}
