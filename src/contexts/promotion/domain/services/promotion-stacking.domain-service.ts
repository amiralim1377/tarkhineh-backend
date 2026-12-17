import { DISCOUNT_TARGET_TYPE } from '../types/discount-target-type.type.js';
import { EXECUTION_SCOPE_TYPE } from '../types/execution-scope-type.type.js';
import { ELIGIBILITY_REJECTION_REASON } from '../types/eligibility-rejection-reason.type.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';
import { STACKING_MODE } from '../types/stacking-mode.type.js';
import type {
  EligiblePromotionCandidate,
  RejectedPromotionCandidate,
} from './promotion-eligibility.domain-service.js';

function getTargetSpecificityRank(candidate: EligiblePromotionCandidate): number {
  switch (candidate.promotion.target.targetType) {
    case DISCOUNT_TARGET_TYPE.PRODUCT:
      return 3;
    case DISCOUNT_TARGET_TYPE.CATEGORY:
      return 2;
    case DISCOUNT_TARGET_TYPE.ORDER:
      return 1;
  }
}

function getScopeSpecificityRank(candidate: EligiblePromotionCandidate): number {
  if (candidate.promotion.ownerType === PROMOTION_OWNER_TYPE.BRANCH) {
    return 3;
  }
  if (
    candidate.promotion.scope.scopeType ===
    EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES
  ) {
    return 2;
  }
  return 1;
}

export interface StackingResolutionResult {
  readonly selectedCandidates: readonly EligiblePromotionCandidate[];
  readonly rejectedCandidates: readonly RejectedPromotionCandidate[];
}

export class PromotionStackingDomainService {
  resolve(
    candidates: readonly EligiblePromotionCandidate[],
  ): StackingResolutionResult {
    const sorted = [...candidates].sort((a, b) => {
      const priorityDiff =
        b.promotion.stacking.priority - a.promotion.stacking.priority;
      if (priorityDiff !== 0) {
        return priorityDiff;
      }

      const targetRankDiff =
        getTargetSpecificityRank(b) - getTargetSpecificityRank(a);
      if (targetRankDiff !== 0) {
        return targetRankDiff;
      }

      const scopeRankDiff =
        getScopeSpecificityRank(b) - getScopeSpecificityRank(a);
      if (scopeRankDiff !== 0) {
        return scopeRankDiff;
      }

      const createdAtDiff =
        a.promotion.createdAt.getTime() - b.promotion.createdAt.getTime();
      if (createdAtDiff !== 0) {
        return createdAtDiff;
      }

      return a.promotion.id.localeCompare(b.promotion.id);
    });

    const selected: EligiblePromotionCandidate[] = [];
    const rejected: RejectedPromotionCandidate[] = [];
    let selectedExclusive = false;
    const occupiedExclusivityGroups = new Set<string>();

    for (const candidate of sorted) {
      const { stacking } = candidate.promotion;

      if (selectedExclusive) {
        rejected.push({
          promotionId: candidate.promotion.id,
          promotionName: candidate.promotion.name,
          activationChannel: candidate.activationChannel,
          couponCode: candidate.coupon?.code.value ?? null,
          reason: ELIGIBILITY_REJECTION_REASON.EXCLUDED_BY_EXCLUSIVE_PROMOTION,
        });
        continue;
      }

      if (
        stacking.stackingMode === STACKING_MODE.EXCLUSIVE &&
        selected.length > 0
      ) {
        rejected.push({
          promotionId: candidate.promotion.id,
          promotionName: candidate.promotion.name,
          activationChannel: candidate.activationChannel,
          couponCode: candidate.coupon?.code.value ?? null,
          reason: ELIGIBILITY_REJECTION_REASON.EXCLUSIVE_PROMOTION_CANNOT_STACK,
        });
        continue;
      }

      if (
        stacking.stackingMode === STACKING_MODE.EXCLUSIVE_IN_GROUP &&
        stacking.exclusivityGroup !== null &&
        occupiedExclusivityGroups.has(stacking.exclusivityGroup)
      ) {
        rejected.push({
          promotionId: candidate.promotion.id,
          promotionName: candidate.promotion.name,
          activationChannel: candidate.activationChannel,
          couponCode: candidate.coupon?.code.value ?? null,
          reason: ELIGIBILITY_REJECTION_REASON.CONFLICT_IN_EXCLUSIVITY_GROUP,
        });
        continue;
      }

      selected.push(candidate);

      if (stacking.stackingMode === STACKING_MODE.EXCLUSIVE) {
        selectedExclusive = true;
      } else if (
        stacking.stackingMode === STACKING_MODE.EXCLUSIVE_IN_GROUP &&
        stacking.exclusivityGroup !== null
      ) {
        occupiedExclusivityGroups.add(stacking.exclusivityGroup);
      }
    }

    return {
      selectedCandidates: Object.freeze(selected),
      rejectedCandidates: Object.freeze(rejected),
    };
  }
}
