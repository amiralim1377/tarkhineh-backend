import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { MerchantAccount } from '../../domain/entities/merchant-account.entity.js';
import type { PaymentRoutingPolicy } from '../../domain/entities/payment-routing-policy.entity.js';

export const MERCHANT_ACCOUNT_REPOSITORY_PORT = Symbol(
  'MERCHANT_ACCOUNT_REPOSITORY_PORT',
);

export const PAYMENT_ROUTING_POLICY_REPOSITORY_PORT = Symbol(
  'PAYMENT_ROUTING_POLICY_REPOSITORY_PORT',
);

export class DuplicateMerchantAccountError extends Error {
  constructor() {
    super(
      'Duplicate merchant account for organization, provider, environment, and credential reference.',
    );
    this.name = DuplicateMerchantAccountError.name;
  }
}

export class MerchantAccountConcurrencyConflictError extends Error {
  constructor(readonly merchantAccountId: string) {
    super(`MerchantAccount "${merchantAccountId}" was modified concurrently.`);
    this.name = MerchantAccountConcurrencyConflictError.name;
  }
}

export class RoutingPolicyConcurrencyConflictError extends Error {
  constructor(readonly policyId: string) {
    super(`PaymentRoutingPolicy "${policyId}" was modified concurrently.`);
    this.name = RoutingPolicyConcurrencyConflictError.name;
  }
}

export interface MerchantAccountRepository {
  findById(
    merchantAccountId: string,
    transactionContext?: TransactionContext,
  ): Promise<MerchantAccount | null>;

  findByIdForUpdate(
    merchantAccountId: string,
    transactionContext: TransactionContext,
  ): Promise<MerchantAccount | null>;

  findByIds(
    organizationId: string,
    ids: readonly string[],
    transactionContext?: TransactionContext,
  ): Promise<readonly MerchantAccount[]>;

  findByOrganization(
    organizationId: string,
    transactionContext?: TransactionContext,
  ): Promise<readonly MerchantAccount[]>;

  findByCredentialSecretRef(
    credentialSecretRef: string,
    transactionContext?: TransactionContext,
  ): Promise<MerchantAccount | null>;

  hasTransactions(
    merchantAccountId: string,
    transactionContext?: TransactionContext,
  ): Promise<boolean>;

  save(
    account: MerchantAccount,
    transactionContext?: TransactionContext,
  ): Promise<void>;

  update(
    account: MerchantAccount,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void>;
}

export interface PaymentRoutingPolicyRepository {
  findOrganizationPolicy(
    organizationId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentRoutingPolicy | null>;

  findBranchPolicy(
    organizationId: string,
    branchId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentRoutingPolicy | null>;

  save(
    policy: PaymentRoutingPolicy,
    transactionContext?: TransactionContext,
  ): Promise<void>;

  update(
    policy: PaymentRoutingPolicy,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void>;
}
