import {
  GATEWAY_HEALTH_STATUS,
  ROUTING_DECISION_MODE,
  ROUTING_SELECTION_MODE,
  type GatewayHealthStatus,
  type MerchantAccountEnvironment,
  type RoutingDecisionMode,
  type RoutingSelectionMode,
} from '../types/payment.types.js';
import {
  RoutingNoEligibleGatewayError,
  RoutingOptionNotAllowedError,
} from '../errors/payment-domain.errors.js';
import type { MerchantAccount } from '../entities/merchant-account.entity.js';
import type { RoutingEntry } from '../value-objects/routing-entry.vo.js';

export interface GatewayHealthSnapshot {
  readonly status: GatewayHealthStatus;
  readonly circuitOpenUntil: Date | null;
}

export interface RoutingCandidate {
  readonly entry: RoutingEntry;
  readonly account: MerchantAccount;
  readonly health: GatewayHealthSnapshot;
  readonly supportsInitiation: boolean;
  readonly supportsCurrency: boolean;
  readonly credentialAvailable: boolean;
}

export interface SelectedRoutingCandidate {
  readonly candidate: RoutingCandidate;
  readonly decisionMode: RoutingDecisionMode;
}

const HEALTH_TIER_RANK: Record<GatewayHealthStatus, number> = {
  [GATEWAY_HEALTH_STATUS.HEALTHY]: 0,
  [GATEWAY_HEALTH_STATUS.DEGRADED]: 1,
  [GATEWAY_HEALTH_STATUS.UNHEALTHY]: 2,
};

/**
 * Pure domain policy implementing effective gateway filtering and deterministic
 * PRIORITY_AND_HEALTH selection.
 *
 * NOTE (OPEN-09): Health tier ranking, circuit-open exclusion, ascending numeric
 * priority, and merchantAccountId tie-breaking are a configurable baseline
 * pending final product ratification.
 */
export class GatewayRoutingPolicy {
  static filterEligibleCandidates(input: {
    readonly candidates: readonly RoutingCandidate[];
    readonly branchId: string;
    readonly environment: MerchantAccountEnvironment;
  }): readonly RoutingCandidate[] {
    return input.candidates.filter(
      (candidate) =>
        candidate.entry.enabled &&
        candidate.account.isActiveForRouting(input.environment) &&
        candidate.account.isEligibleForBranch(input.branchId) &&
        candidate.supportsInitiation &&
        candidate.supportsCurrency &&
        candidate.credentialAvailable,
    );
  }

  static listCustomerSelectable(input: {
    readonly selectionMode: RoutingSelectionMode;
    readonly eligibleCandidates: readonly RoutingCandidate[];
    readonly now: Date;
  }): readonly RoutingCandidate[] {
    if (
      input.selectionMode !== ROUTING_SELECTION_MODE.CUSTOMER_CHOICE &&
      input.selectionMode !== ROUTING_SELECTION_MODE.BOTH
    ) {
      return [];
    }

    return input.eligibleCandidates
      .filter((candidate) => candidate.entry.customerSelectable)
      .sort((a, b) =>
        GatewayRoutingPolicy.compareByHealthAndPriority(a, b, input.now),
      );
  }

  static selectForAttempt(input: {
    readonly selectionMode: RoutingSelectionMode;
    readonly eligibleCandidates: readonly RoutingCandidate[];
    readonly selectedMerchantAccountId?: string | null;
    readonly excludeMerchantAccountIds?: readonly string[];
    readonly isFallbackAttempt: boolean;
    readonly now: Date;
  }): SelectedRoutingCandidate {
    if (
      input.selectedMerchantAccountId !== undefined &&
      input.selectedMerchantAccountId !== null
    ) {
      if (
        input.selectionMode !== ROUTING_SELECTION_MODE.CUSTOMER_CHOICE &&
        input.selectionMode !== ROUTING_SELECTION_MODE.BOTH
      ) {
        throw new RoutingOptionNotAllowedError(
          'Customer-selected gateway routing is disabled for this branch/organization.',
        );
      }

      const chosen = input.eligibleCandidates.find(
        (candidate) =>
          candidate.account.id === input.selectedMerchantAccountId &&
          candidate.entry.customerSelectable,
      );

      if (!chosen) {
        throw new RoutingOptionNotAllowedError(
          'Selected payment gateway option is not available or not eligible for this order.',
        );
      }

      return {
        candidate: chosen,
        decisionMode: ROUTING_DECISION_MODE.CUSTOMER_CHOICE,
      };
    }

    if (
      input.selectionMode !== ROUTING_SELECTION_MODE.AUTOMATIC &&
      input.selectionMode !== ROUTING_SELECTION_MODE.BOTH
    ) {
      throw new RoutingOptionNotAllowedError(
        'Automatic gateway routing is disabled; a customer-selectable gateway option is required.',
      );
    }

    const excludedSet = new Set(input.excludeMerchantAccountIds ?? []);
    let automaticCandidates = input.eligibleCandidates.filter(
      (candidate) => candidate.entry.automaticEligible,
    );

    if (automaticCandidates.length === 0) {
      throw new RoutingNoEligibleGatewayError(
        'No eligible payment gateway is available for automatic routing.',
      );
    }

    // Prefer non-excluded gateways on fallback, but allow retrying if none remain.
    const nonExcluded = automaticCandidates.filter(
      (candidate) => !excludedSet.has(candidate.account.id),
    );
    if (nonExcluded.length > 0) {
      automaticCandidates = nonExcluded;
    }

    // Exclude accounts with an actively open health circuit.
    const availableByHealth = automaticCandidates.filter(
      (candidate) =>
        !(
          candidate.health.status === GATEWAY_HEALTH_STATUS.UNHEALTHY &&
          candidate.health.circuitOpenUntil !== null &&
          candidate.health.circuitOpenUntil.getTime() > input.now.getTime()
        ),
    );

    if (availableByHealth.length === 0) {
      throw new RoutingNoEligibleGatewayError(
        'All eligible payment gateways are currently unhealthy or unavailable.',
      );
    }

    const sorted = [...availableByHealth].sort((a, b) =>
      GatewayRoutingPolicy.compareByHealthAndPriority(a, b, input.now),
    );

    return {
      candidate: sorted[0]!,
      decisionMode:
        input.isFallbackAttempt && excludedSet.size > 0
          ? ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK
          : ROUTING_DECISION_MODE.AUTOMATIC,
    };
  }

  private static compareByHealthAndPriority(
    a: RoutingCandidate,
    b: RoutingCandidate,
    now: Date,
  ): number {
    const aEffective = GatewayRoutingPolicy.effectiveHealthStatus(a.health, now);
    const bEffective = GatewayRoutingPolicy.effectiveHealthStatus(b.health, now);
    const healthDiff = HEALTH_TIER_RANK[aEffective] - HEALTH_TIER_RANK[bEffective];
    if (healthDiff !== 0) {
      return healthDiff;
    }
    const priorityDiff = a.entry.priority - b.entry.priority;
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return a.account.id.localeCompare(b.account.id);
  }

  private static effectiveHealthStatus(
    health: GatewayHealthSnapshot,
    now: Date,
  ): GatewayHealthStatus {
    // Once a circuit-open window elapses, treat as DEGRADED (half-open probe).
    if (
      health.status === GATEWAY_HEALTH_STATUS.UNHEALTHY &&
      health.circuitOpenUntil !== null &&
      health.circuitOpenUntil.getTime() <= now.getTime()
    ) {
      return GATEWAY_HEALTH_STATUS.DEGRADED;
    }
    return health.status;
  }
}
