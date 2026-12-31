import { Inject, Injectable } from '@nestjs/common';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  GatewayRoutingPolicy,
  type RoutingCandidate,
  type SelectedRoutingCandidate,
} from '../../domain/policies/gateway-routing.policy.js';
import {
  GATEWAY_HEALTH_STATUS,
  ROUTING_CONFIGURATION_MODE,
  ROUTING_SELECTION_MODE,
  type PaymentCurrency,
  type RoutingSelectionMode,
} from '../../domain/types/payment.types.js';
import { PaymentRoutingPolicyNotFoundError } from '../errors/payment-application.errors.js';
import {
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  PAYMENT_ROUTING_POLICY_REPOSITORY_PORT,
  type MerchantAccountRepository,
  type PaymentRoutingPolicyRepository,
} from '../ports/merchant-and-routing.repository.port.js';
import {
  PAYMENT_GATEWAY_REGISTRY,
  type PaymentGatewayRegistry,
} from '../ports/payment-gateway.port.js';
import {
  PAYMENT_SECRET_RESOLVER_PORT,
  type PaymentSecretResolverPort,
} from '../ports/payment-secret-resolver.port.js';
import {
  GATEWAY_HEALTH_REPOSITORY_PORT,
  PAYMENT_CONFIG_PORT,
  type GatewayHealthRepository,
  type PaymentConfigPort,
} from '../ports/payment-supporting.ports.js';

export interface ResolvedEffectiveRouting {
  readonly selectionMode: RoutingSelectionMode;
  readonly configurationSource: 'ORGANIZATION' | 'BRANCH_OVERRIDE';
  readonly eligibleCandidates: readonly RoutingCandidate[];
}

@Injectable()
export class PaymentRoutingService {
  constructor(
    @Inject(PAYMENT_ROUTING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: PaymentRoutingPolicyRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(GATEWAY_HEALTH_REPOSITORY_PORT)
    private readonly healthRepository: GatewayHealthRepository,
    @Inject(PAYMENT_GATEWAY_REGISTRY)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(PAYMENT_CONFIG_PORT)
    private readonly configPort: PaymentConfigPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async resolveEffectiveRouting(input: {
    readonly organizationId: string;
    readonly branchId: string;
    readonly currency: PaymentCurrency;
  }): Promise<ResolvedEffectiveRouting> {
    const branchPolicy = await this.policyRepository.findBranchPolicy(
      input.organizationId,
      input.branchId,
    );

    const isOverride =
      branchPolicy !== null &&
      branchPolicy.configurationMode === ROUTING_CONFIGURATION_MODE.OVERRIDE;

    const effectivePolicy = isOverride
      ? branchPolicy
      : await this.policyRepository.findOrganizationPolicy(input.organizationId);

    if (!effectivePolicy) {
      throw new PaymentRoutingPolicyNotFoundError(
        isOverride
          ? `branch "${input.branchId}"`
          : `organization "${input.organizationId}"`,
      );
    }

    const accountIds = effectivePolicy.entries.map(
      (entry) => entry.merchantAccountId,
    );
    const [accounts, healthMap] = await Promise.all([
      accountIds.length > 0
        ? this.merchantAccountRepository.findByIds(
            input.organizationId,
            accountIds,
          )
        : Promise.resolve([]),
      accountIds.length > 0
        ? this.healthRepository.findByMerchantAccountIds(accountIds)
        : Promise.resolve(new Map()),
    ]);

    const accountsById = new Map(
      accounts.map((account) => [account.id, account]),
    );
    const runtimeConfig = this.configPort.getConfig();

    const rawCandidates: RoutingCandidate[] = [];
    for (const entry of effectivePolicy.entries) {
      const account = accountsById.get(entry.merchantAccountId);
      if (!account) {
        continue;
      }

      const adapter = this.gatewayRegistry.findAdapter(account.provider.value);
      const healthRecord = healthMap.get(account.id);

      rawCandidates.push({
        entry,
        account,
        health: {
          status: healthRecord?.status ?? GATEWAY_HEALTH_STATUS.HEALTHY,
          circuitOpenUntil: healthRecord?.circuitOpenUntil ?? null,
        },
        supportsInitiation:
          adapter !== null &&
          adapter.capabilities.supportsInitiation &&
          adapter.capabilities.supportedEnvironments.includes(
            runtimeConfig.activeEnvironment,
          ),
        supportsCurrency:
          adapter !== null &&
          adapter.capabilities.supportedCurrencies.includes(input.currency),
        credentialAvailable:
          account.organizationId === input.organizationId &&
          this.secretResolver.hasCredential(account.credentialSecretRef.value, {
            organizationId: account.organizationId,
            credentialVersion: account.activeCredentialVersion,
          }),
      });
    }

    const eligibleCandidates = GatewayRoutingPolicy.filterEligibleCandidates({
      candidates: rawCandidates,
      branchId: input.branchId,
      environment: runtimeConfig.activeEnvironment,
    });

    return {
      selectionMode: effectivePolicy.selectionMode,
      configurationSource: isOverride ? 'BRANCH_OVERRIDE' : 'ORGANIZATION',
      eligibleCandidates,
    };
  }

  selectCandidate(input: {
    readonly effective: ResolvedEffectiveRouting;
    readonly selectedMerchantAccountId?: string | null;
    readonly excludeMerchantAccountIds?: readonly string[];
    readonly isFallbackAttempt: boolean;
  }): SelectedRoutingCandidate {
    return GatewayRoutingPolicy.selectForAttempt({
      selectionMode: input.effective.selectionMode,
      eligibleCandidates: input.effective.eligibleCandidates,
      selectedMerchantAccountId: input.selectedMerchantAccountId,
      excludeMerchantAccountIds: input.excludeMerchantAccountIds,
      isFallbackAttempt: input.isFallbackAttempt,
      now: this.clock.now(),
    });
  }

  listCustomerSelectableOptions(effective: ResolvedEffectiveRouting) {
    const now = this.clock.now();
    const options = GatewayRoutingPolicy.listCustomerSelectable({
      selectionMode: effective.selectionMode,
      eligibleCandidates: effective.eligibleCandidates,
      now,
    });

    return {
      selectionMode: effective.selectionMode,
      automaticRoutingAllowed:
        effective.selectionMode === ROUTING_SELECTION_MODE.AUTOMATIC ||
        effective.selectionMode === ROUTING_SELECTION_MODE.BOTH,
      customerSelectionAllowed:
        effective.selectionMode === ROUTING_SELECTION_MODE.CUSTOMER_CHOICE ||
        effective.selectionMode === ROUTING_SELECTION_MODE.BOTH,
      options: options.map((candidate) => {
        const adapter = this.gatewayRegistry.getAdapter(
          candidate.account.provider.value,
        );
        return {
          merchantAccountId: candidate.account.id,
          provider: candidate.account.provider.value,
          displayName: candidate.account.displayName,
          priority: candidate.entry.priority,
          healthStatus: candidate.health.status,
          supportsFullRefund: adapter.capabilities.supportsFullRefund,
          supportsPartialRefund: adapter.capabilities.supportsPartialRefund,
        };
      }),
    };
  }
}
