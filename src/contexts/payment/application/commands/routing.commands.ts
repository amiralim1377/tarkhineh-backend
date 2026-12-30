import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import { MerchantAccount } from '../../domain/entities/merchant-account.entity.js';
import { PaymentRoutingPolicy } from '../../domain/entities/payment-routing-policy.entity.js';
import { InvalidPaymentDataError } from '../../domain/errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../../domain/errors/payment-error-code.js';
import {
  BRANCH_ELIGIBILITY_MODE,
  ROUTING_CONFIGURATION_MODE,
  type BranchEligibilityMode,
  type MerchantAccountEnvironment,
  type MerchantAccountStatus,
  type RoutingSelectionMode,
} from '../../domain/types/payment.types.js';
import { CredentialSecretRef } from '../../domain/value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from '../../domain/value-objects/gateway-provider-code.vo.js';
import { RoutingEntry } from '../../domain/value-objects/routing-entry.vo.js';
import {
  MerchantAccountDuplicateError,
  MerchantAccountNotFoundError,
  PaymentAuthorizationDeniedError,
  PaymentBranchNotFoundError,
  PaymentConcurrencyConflictAppError,
  PaymentOrganizationNotFoundError,
} from '../errors/payment-application.errors.js';
import { PaymentReadModelMapper } from '../mappers/payment-read-model.mapper.js';
import {
  DuplicateMerchantAccountError,
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  MerchantAccountConcurrencyConflictError,
  PAYMENT_ROUTING_POLICY_REPOSITORY_PORT,
  RoutingPolicyConcurrencyConflictError,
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
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_ORGANIZATION_BRANCH_PORT,
  type PaymentAuthorizationPort,
  type PaymentOrganizationBranchPort,
} from '../ports/payment-supporting.ports.js';
import type {
  MerchantAccountReadModel,
  PaymentRoutingPolicyReadModel,
} from '../read-models/payment.read-models.js';

export class CreateMerchantAccountCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly provider: string;
      readonly displayName: string;
      readonly environment: MerchantAccountEnvironment;
      readonly credentialSecretRef: string;
      readonly branchEligibilityMode?: BranchEligibilityMode;
      readonly allowedBranchIds?: readonly string[];
      readonly status?: MerchantAccountStatus;
    },
  ) {}
}

@CommandHandler(CreateMerchantAccountCommand)
export class CreateMerchantAccountHandler implements ICommandHandler<
  CreateMerchantAccountCommand,
  MerchantAccountReadModel
> {
  constructor(
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_ORGANIZATION_BRANCH_PORT)
    private readonly orgBranchPort: PaymentOrganizationBranchPort,
    @Inject(PAYMENT_GATEWAY_REGISTRY)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: CreateMerchantAccountCommand,
  ): Promise<MerchantAccountReadModel> {
    const allowed = await this.authorizationPort.canManageOrganizationPayments(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const org = await this.orgBranchPort.findOrganizationById(
      command.input.organizationId,
    );
    if (!org) {
      throw new PaymentOrganizationNotFoundError(command.input.organizationId);
    }

    const provider = GatewayProviderCode.create(command.input.provider);
    this.gatewayRegistry.getAdapter(provider.value);

    const branchEligibilityMode =
      command.input.branchEligibilityMode ??
      BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES;
    const allowedBranchIds = command.input.allowedBranchIds ?? [];
    if (
      branchEligibilityMode === BRANCH_ELIGIBILITY_MODE.SELECTED_BRANCHES &&
      allowedBranchIds.length > 0
    ) {
      const branches =
        await this.orgBranchPort.findBranchesByOrganizationAndIds(
          command.input.organizationId,
          allowedBranchIds,
        );
      if (branches.length !== new Set(allowedBranchIds).size) {
        throw new PaymentBranchNotFoundError(allowedBranchIds.join(', '));
      }
    }

    const account = MerchantAccount.create({
      organizationId: command.input.organizationId,
      provider,
      displayName: command.input.displayName,
      environment: command.input.environment,
      credentialSecretRef: CredentialSecretRef.create(
        command.input.credentialSecretRef,
      ),
      branchEligibilityMode,
      allowedBranchIds,
      status: command.input.status,
      now: this.clock.now(),
    });

    try {
      await this.merchantAccountRepository.save(account);
    } catch (error) {
      if (error instanceof DuplicateMerchantAccountError) {
        throw new MerchantAccountDuplicateError();
      }
      throw error;
    }

    return PaymentReadModelMapper.toMerchantAccountReadModel(
      account,
      this.secretResolver.hasCredential(account.credentialSecretRef.value),
    );
  }
}

export class UpdateMerchantAccountCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly merchantAccountId: string;
      readonly displayName?: string;
      readonly credentialSecretRef?: string;
      readonly branchEligibilityMode?: BranchEligibilityMode;
      readonly allowedBranchIds?: readonly string[];
      readonly status?: MerchantAccountStatus;
    },
  ) {}
}

@CommandHandler(UpdateMerchantAccountCommand)
export class UpdateMerchantAccountHandler implements ICommandHandler<
  UpdateMerchantAccountCommand,
  MerchantAccountReadModel
> {
  constructor(
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_ORGANIZATION_BRANCH_PORT)
    private readonly orgBranchPort: PaymentOrganizationBranchPort,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: UpdateMerchantAccountCommand,
  ): Promise<MerchantAccountReadModel> {
    const allowed = await this.authorizationPort.canManageOrganizationPayments(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const account = await this.merchantAccountRepository.findById(
      command.input.merchantAccountId,
    );
    if (!account || account.organizationId !== command.input.organizationId) {
      throw new MerchantAccountNotFoundError(command.input.merchantAccountId);
    }

    if (
      command.input.branchEligibilityMode ===
        BRANCH_ELIGIBILITY_MODE.SELECTED_BRANCHES &&
      command.input.allowedBranchIds &&
      command.input.allowedBranchIds.length > 0
    ) {
      const branches =
        await this.orgBranchPort.findBranchesByOrganizationAndIds(
          command.input.organizationId,
          command.input.allowedBranchIds,
        );
      if (branches.length !== new Set(command.input.allowedBranchIds).size) {
        throw new PaymentBranchNotFoundError(
          command.input.allowedBranchIds.join(', '),
        );
      }
    }

    const hasTransactions =
      await this.merchantAccountRepository.hasTransactions(account.id);
    const expectedVersion = account.version;
    account.update({
      displayName: command.input.displayName,
      credentialSecretRef:
        command.input.credentialSecretRef !== undefined
          ? CredentialSecretRef.create(command.input.credentialSecretRef)
          : undefined,
      hasExistingTransactions: hasTransactions,
      branchEligibilityMode: command.input.branchEligibilityMode,
      allowedBranchIds: command.input.allowedBranchIds,
      status: command.input.status,
      now: this.clock.now(),
    });

    try {
      await this.merchantAccountRepository.update(account, expectedVersion);
    } catch (error) {
      if (error instanceof DuplicateMerchantAccountError) {
        throw new MerchantAccountDuplicateError();
      }
      if (error instanceof MerchantAccountConcurrencyConflictError) {
        throw new PaymentConcurrencyConflictAppError(
          'MerchantAccount',
          account.id,
        );
      }
      throw error;
    }

    return PaymentReadModelMapper.toMerchantAccountReadModel(
      account,
      this.secretResolver.hasCredential(account.credentialSecretRef.value),
    );
  }
}

export class DeactivateMerchantAccountCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly merchantAccountId: string;
    },
  ) {}
}

@CommandHandler(DeactivateMerchantAccountCommand)
export class DeactivateMerchantAccountHandler implements ICommandHandler<
  DeactivateMerchantAccountCommand,
  MerchantAccountReadModel
> {
  constructor(
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: DeactivateMerchantAccountCommand,
  ): Promise<MerchantAccountReadModel> {
    const allowed = await this.authorizationPort.canManageOrganizationPayments(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const account = await this.merchantAccountRepository.findById(
      command.input.merchantAccountId,
    );
    if (!account || account.organizationId !== command.input.organizationId) {
      throw new MerchantAccountNotFoundError(command.input.merchantAccountId);
    }

    const expectedVersion = account.version;
    account.deactivate(this.clock.now());
    try {
      await this.merchantAccountRepository.update(account, expectedVersion);
    } catch (error) {
      if (error instanceof MerchantAccountConcurrencyConflictError) {
        throw new PaymentConcurrencyConflictAppError(
          'MerchantAccount',
          account.id,
        );
      }
      throw error;
    }

    return PaymentReadModelMapper.toMerchantAccountReadModel(
      account,
      this.secretResolver.hasCredential(account.credentialSecretRef.value),
    );
  }
}

export interface RoutingEntryCommandInput {
  readonly merchantAccountId: string;
  readonly priority: number;
  readonly customerSelectable: boolean;
  readonly automaticEligible: boolean;
  readonly enabled: boolean;
}

export class ConfigureOrganizationRoutingPolicyCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly selectionMode: RoutingSelectionMode;
      readonly entries: readonly RoutingEntryCommandInput[];
    },
  ) {}
}

@CommandHandler(ConfigureOrganizationRoutingPolicyCommand)
export class ConfigureOrganizationRoutingPolicyHandler implements ICommandHandler<
  ConfigureOrganizationRoutingPolicyCommand,
  PaymentRoutingPolicyReadModel
> {
  constructor(
    @Inject(PAYMENT_ROUTING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: PaymentRoutingPolicyRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_ORGANIZATION_BRANCH_PORT)
    private readonly orgBranchPort: PaymentOrganizationBranchPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ConfigureOrganizationRoutingPolicyCommand,
  ): Promise<PaymentRoutingPolicyReadModel> {
    const allowed = await this.authorizationPort.canManageOrganizationPayments(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const org = await this.orgBranchPort.findOrganizationById(
      command.input.organizationId,
    );
    if (!org) {
      throw new PaymentOrganizationNotFoundError(command.input.organizationId);
    }

    const entries = command.input.entries.map((entry) =>
      RoutingEntry.create(entry),
    );
    await this.assertAccountsOwnedByOrg(command.input.organizationId, entries);

    const existing = await this.policyRepository.findOrganizationPolicy(
      command.input.organizationId,
    );
    const now = this.clock.now();

    if (existing) {
      const expectedVersion = existing.version;
      existing.updateOrganizationPolicy({
        selectionMode: command.input.selectionMode,
        entries,
        now,
      });
      try {
        await this.policyRepository.update(existing, expectedVersion);
      } catch (error) {
        if (error instanceof RoutingPolicyConcurrencyConflictError) {
          throw new PaymentConcurrencyConflictAppError(
            'PaymentRoutingPolicy',
            existing.id,
          );
        }
        throw error;
      }
      return PaymentReadModelMapper.toRoutingPolicyReadModel(existing);
    }

    const policy = PaymentRoutingPolicy.createOrganizationPolicy({
      organizationId: command.input.organizationId,
      selectionMode: command.input.selectionMode,
      entries,
      now,
    });
    await this.policyRepository.save(policy);
    return PaymentReadModelMapper.toRoutingPolicyReadModel(policy);
  }

  private async assertAccountsOwnedByOrg(
    organizationId: string,
    entries: readonly RoutingEntry[],
  ): Promise<void> {
    if (entries.length === 0) {
      return;
    }
    const ids = entries.map((e) => e.merchantAccountId);
    const found = await this.merchantAccountRepository.findByIds(
      organizationId,
      ids,
    );
    if (found.length !== ids.length) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        'All routing policy entries must reference merchant accounts owned by the same organization.',
      );
    }
  }
}

export class ConfigureBranchRoutingPolicyCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly branchId: string;
      readonly configurationMode: 'INHERIT' | 'OVERRIDE';
      readonly selectionMode: RoutingSelectionMode;
      readonly entries: readonly RoutingEntryCommandInput[];
    },
  ) {}
}

@CommandHandler(ConfigureBranchRoutingPolicyCommand)
export class ConfigureBranchRoutingPolicyHandler implements ICommandHandler<
  ConfigureBranchRoutingPolicyCommand,
  PaymentRoutingPolicyReadModel
> {
  constructor(
    @Inject(PAYMENT_ROUTING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: PaymentRoutingPolicyRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_ORGANIZATION_BRANCH_PORT)
    private readonly orgBranchPort: PaymentOrganizationBranchPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ConfigureBranchRoutingPolicyCommand,
  ): Promise<PaymentRoutingPolicyReadModel> {
    const allowed = await this.authorizationPort.canManageBranchRouting(
      command.input.actorUserId,
      command.input.organizationId,
      command.input.branchId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const branch = await this.orgBranchPort.findBranchById(
      command.input.branchId,
    );
    if (!branch || branch.organizationId !== command.input.organizationId) {
      throw new PaymentBranchNotFoundError(command.input.branchId);
    }

    const entries =
      command.input.configurationMode === ROUTING_CONFIGURATION_MODE.INHERIT
        ? []
        : command.input.entries.map((entry) => RoutingEntry.create(entry));

    if (entries.length > 0) {
      const ids = entries.map((e) => e.merchantAccountId);
      const found = await this.merchantAccountRepository.findByIds(
        command.input.organizationId,
        ids,
      );
      if (found.length !== ids.length) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
          'Branch override entries must reference organization-owned merchant accounts.',
        );
      }
      for (const account of found) {
        if (!account.isEligibleForBranch(command.input.branchId)) {
          throw new InvalidPaymentDataError(
            PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
            `Merchant account "${account.id}" is not eligible for branch "${command.input.branchId}".`,
          );
        }
      }
    }

    const existing = await this.policyRepository.findBranchPolicy(
      command.input.organizationId,
      command.input.branchId,
    );
    const now = this.clock.now();

    if (existing) {
      const expectedVersion = existing.version;
      existing.updateBranchPolicy({
        configurationMode: command.input.configurationMode,
        selectionMode: command.input.selectionMode,
        entries,
        now,
      });
      try {
        await this.policyRepository.update(existing, expectedVersion);
      } catch (error) {
        if (error instanceof RoutingPolicyConcurrencyConflictError) {
          throw new PaymentConcurrencyConflictAppError(
            'PaymentRoutingPolicy',
            existing.id,
          );
        }
        throw error;
      }
      return PaymentReadModelMapper.toRoutingPolicyReadModel(existing);
    }

    const policy = PaymentRoutingPolicy.createBranchPolicy({
      organizationId: command.input.organizationId,
      branchId: command.input.branchId,
      configurationMode: command.input.configurationMode,
      selectionMode: command.input.selectionMode,
      entries,
      now,
    });
    await this.policyRepository.save(policy);
    return PaymentReadModelMapper.toRoutingPolicyReadModel(policy);
  }
}
