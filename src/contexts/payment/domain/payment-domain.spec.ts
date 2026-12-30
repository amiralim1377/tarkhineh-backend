import { describe, expect, it } from 'vitest';

import { UniqueId } from '../../../shared/domain/value-objects/unique-id.vo.js';
import { MerchantAccount } from './entities/merchant-account.entity.js';
import { PaymentRoutingPolicy } from './entities/payment-routing-policy.entity.js';
import { Payment } from './entities/payment.entity.js';
import { Refund } from './entities/refund.entity.js';
import {
  InvalidPaymentDataError,
  PaymentAlreadySettledError,
  PaymentAttemptBlockedError,
  PaymentCalculationOverflowError,
  PaymentSettlementMismatchError,
  PaymentStateTransitionNotAllowedError,
  RefundApprovalRequiredError,
  RefundStateTransitionNotAllowedError,
  RoutingNoEligibleGatewayError,
  RoutingOptionNotAllowedError,
} from './errors/payment-domain.errors.js';
import { GatewayRoutingPolicy } from './policies/gateway-routing.policy.js';
import {
  BRANCH_ELIGIBILITY_MODE,
  GATEWAY_HEALTH_STATUS,
  MERCHANT_ACCOUNT_ENVIRONMENT,
  MERCHANT_ACCOUNT_STATUS,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
  REFUND_SOURCE_TYPE,
  REFUND_STATUS,
  ROUTING_DECISION_MODE,
  ROUTING_SELECTION_MODE,
} from './types/payment.types.js';
import { CredentialSecretRef } from './value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from './value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from './value-objects/idempotency-key.vo.js';
import { PaymentDeadline } from './value-objects/payment-deadline.vo.js';
import { PaymentMoney } from './value-objects/payment-money.vo.js';
import { ProviderTransactionRef } from './value-objects/provider-transaction-ref.vo.js';
import { RoutingEntry } from './value-objects/routing-entry.vo.js';

const NOW = new Date('2026-12-30T10:00:00.000Z');
const EXPIRES_AT = new Date('2026-12-30T10:15:00.000Z');
const AFTER_EXPIRY = new Date('2026-12-30T10:20:00.000Z');

function createTestPayment(): Payment {
  return Payment.create({
    id: new UniqueId('pay-1'),
    organizationId: 'org-1',
    branchId: 'branch-1',
    orderId: 'order-1',
    customerId: 'cust-1',
    pricingQuoteId: 'quote-1',
    orderPayableAmount: PaymentMoney.fromPositiveToman(250_000),
    gatewayFeeAmount: PaymentMoney.zero(),
    idempotencyKey: IdempotencyKey.create('idem-key-1'),
    requestFingerprint: 'fp-1',
    expiresAt: EXPIRES_AT,
    now: NOW,
  });
}

describe('Payment Domain Value Objects', () => {
  it('validates PaymentMoney strictly as safe non-negative integer Toman with BigInt safety', () => {
    const a = PaymentMoney.fromPositiveToman(100_000);
    const b = PaymentMoney.fromToman(50_000);
    expect(a.add(b).amountInToman).toBe(150_000);
    expect(a.subtract(b).amountInToman).toBe(50_000);
    expect(PaymentMoney.fromBigIntToman(a.toBigInt(), 'test').equals(a)).toBe(true);

    expect(() => PaymentMoney.fromToman(-1)).toThrow(InvalidPaymentDataError);
    expect(() => PaymentMoney.fromToman(10.5)).toThrow(InvalidPaymentDataError);
    expect(() => PaymentMoney.fromPositiveToman(0)).toThrow(
      InvalidPaymentDataError,
    );
    expect(() => b.subtract(a)).toThrow(InvalidPaymentDataError);
    expect(() =>
      PaymentMoney.fromBigIntToman(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 'big'),
    ).toThrow(PaymentCalculationOverflowError);
    expect(() =>
      PaymentMoney.fromToman(Number.MAX_SAFE_INTEGER).add(
        PaymentMoney.fromPositiveToman(1),
      ),
    ).toThrow(PaymentCalculationOverflowError);
  });

  it('validates IdempotencyKey, GatewayProviderCode, CredentialSecretRef, and PaymentDeadline', () => {
    expect(IdempotencyKey.create('  abc-123  ').value).toBe('abc-123');
    expect(() => IdempotencyKey.create('   ')).toThrow(InvalidPaymentDataError);
    expect(() => IdempotencyKey.create('has space')).toThrow(
      InvalidPaymentDataError,
    );

    expect(GatewayProviderCode.create('fake').value).toBe('FAKE');
    expect(() => GatewayProviderCode.create('bad-code!')).toThrow(
      InvalidPaymentDataError,
    );

    expect(CredentialSecretRef.create('ORG_PRIMARY_FAKE').value).toBe(
      'ORG_PRIMARY_FAKE',
    );
    expect(() => CredentialSecretRef.create('database_url')).toThrow(
      InvalidPaymentDataError,
    );
    expect(() => CredentialSecretRef.create('a;b')).toThrow(
      InvalidPaymentDataError,
    );

    expect(PaymentDeadline.create(EXPIRES_AT, NOW).isExpired(NOW)).toBe(false);
    expect(PaymentDeadline.create(EXPIRES_AT, NOW).isExpired(AFTER_EXPIRY)).toBe(
      true,
    );
    expect(() => PaymentDeadline.create(NOW, NOW)).toThrow(
      InvalidPaymentDataError,
    );
  });
});

describe('Payment & PaymentAttempt Aggregate Invariants', () => {
  it('enforces full settlement, single active attempt, immutable pinning, and idempotent verification', () => {
    const payment = createTestPayment();
    const attempt = payment.startAttempt({
      attemptId: new UniqueId('att-1'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-1',
      now: NOW,
    });

    expect(payment.status).toBe(PAYMENT_STATUS.PROCESSING);
    expect(attempt.amount.amountInToman).toBe(250_000);
    expect(() =>
      payment.startAttempt({
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
        callbackTokenHash: 'hash-2',
        now: NOW,
      }),
    ).toThrow(PaymentAttemptBlockedError);

    payment.markAttemptInitiationPending(attempt.id, NOW);
    payment.markAttemptAwaitingCustomer({
      attemptId: attempt.id,
      providerTransactionId: 'tx-1',
      redirectUrl: 'https://fake.local/pay',
      now: NOW,
    });

    // Wrong amount must be rejected.
    expect(() =>
      payment.recordAttemptSucceeded({
        attemptId: attempt.id,
        evidence: {
          provider: GatewayProviderCode.FAKE,
          merchantAccountId: 'acct-1',
          amount: PaymentMoney.fromPositiveToman(249_999),
          transactionRef: ProviderTransactionRef.create({
            providerTransactionId: 'tx-1',
          }),
          verifiedAt: NOW,
        },
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      }),
    ).toThrow(PaymentSettlementMismatchError);

    // Valid full settlement succeeds once.
    const first = payment.recordAttemptSucceeded({
      attemptId: attempt.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: 'acct-1',
        amount: PaymentMoney.fromPositiveToman(250_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'tx-1',
        }),
        verifiedAt: NOW,
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(first.becameSettled).toBe(true);
    expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);

    // Duplicate replay with matching transaction ID is idempotent no-op.
    const second = payment.recordAttemptSucceeded({
      attemptId: attempt.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: 'acct-1',
        amount: PaymentMoney.fromPositiveToman(250_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'tx-1',
        }),
        verifiedAt: NOW,
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(second.becameSettled).toBe(false);

    // Cannot start a new attempt after settlement.
    expect(() =>
      payment.startAttempt({
        merchantAccountId: 'acct-1',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
        callbackTokenHash: 'hash-3',
        now: NOW,
      }),
    ).toThrow(PaymentAlreadySettledError);
  });

  it('blocks retries, cancellation, and expiration while attempt outcome is UNKNOWN', () => {
    const payment = createTestPayment();
    const attempt = payment.startAttempt({
      attemptId: new UniqueId('att-u1'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-1',
      now: NOW,
    });
    payment.markAttemptInitiationPending(attempt.id, NOW);
    payment.recordAttemptUnknown({
      attemptId: attempt.id,
      reasonCode: 'TIMEOUT',
      nextReconcileAt: new Date(NOW.getTime() + 60_000),
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: NOW,
    });

    expect(payment.status).toBe(PAYMENT_STATUS.REQUIRES_RECONCILIATION);
    expect(attempt.status).toBe(PAYMENT_ATTEMPT_STATUS.UNKNOWN);

    expect(() =>
      payment.startAttempt({
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
        callbackTokenHash: 'hash-2',
        now: NOW,
      }),
    ).toThrow(PaymentAttemptBlockedError);

    expect(() =>
      payment.cancel({
        actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
        actorUserId: 'cust-1',
        now: NOW,
      }),
    ).toThrow(PaymentStateTransitionNotAllowedError);

    expect(() => payment.expire(AFTER_EXPIRY)).toThrow(
      PaymentStateTransitionNotAllowedError,
    );

    // Reconciliation establishes definitive non-settlement before deadline -> back to PENDING.
    payment.recordAttemptFailed({
      attemptId: attempt.id,
      failureCode: 'NOT_CHARGED',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: new Date(NOW.getTime() + 120_000),
    });
    expect(payment.status).toBe(PAYMENT_STATUS.PENDING);

    // Now retry is allowed!
    const retry = payment.startAttempt({
      attemptId: new UniqueId('att-u2'),
      merchantAccountId: 'acct-2',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
      callbackTokenHash: 'hash-3',
      now: new Date(NOW.getTime() + 125_000),
    });
    expect(retry.attemptNumber).toBe(2);
  });

  it('recovers late verified settlement after EXPIRED without discarding collected money', () => {
    const payment = createTestPayment();
    const attempt = payment.startAttempt({
      attemptId: new UniqueId('att-late'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-1',
      now: NOW,
    });
    payment.markAttemptInitiationPending(attempt.id, NOW);
    payment.recordAttemptUnknown({
      attemptId: attempt.id,
      reasonCode: 'TIMEOUT',
      nextReconcileAt: AFTER_EXPIRY,
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: NOW,
    });
    payment.recordAttemptExpiredAfterInquiry({
      attemptId: attempt.id,
      now: AFTER_EXPIRY,
    });
    expect(payment.status).toBe(PAYMENT_STATUS.EXPIRED);

    payment.recordAttemptSucceeded({
      attemptId: attempt.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: 'acct-1',
        amount: PaymentMoney.fromPositiveToman(250_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'late-tx-1',
        }),
        verifiedAt: new Date(AFTER_EXPIRY.getTime() + 5_000),
      },
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
    });
    expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(payment.lateSettlement).toBe(true);
    expect(attempt.lateSettlement).toBe(true);
  });
});

describe('MerchantAccount, RoutingPolicy, and GatewayRoutingPolicy', () => {
  function buildAccount(
    id: string,
    mode: 'ALL_BRANCHES' | 'SELECTED_BRANCHES' = 'ALL_BRANCHES',
    allowed: string[] = [],
  ) {
    return MerchantAccount.create({
      id: new UniqueId(id),
      organizationId: 'org-1',
      provider: GatewayProviderCode.FAKE,
      displayName: `Account ${id}`,
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create(`ORG_${id.toUpperCase()}`),
      branchEligibilityMode: mode,
      allowedBranchIds: allowed,
      status: MERCHANT_ACCOUNT_STATUS.ACTIVE,
      now: NOW,
    });
  }

  it('enforces central Organization ownership and branch eligibility rules', () => {
    const restricted = buildAccount('acc1', BRANCH_ELIGIBILITY_MODE.SELECTED_BRANCHES, ['branch-a']);
    expect(restricted.ownerBranchId).toBeNull();
    expect(restricted.isEligibleForBranch('branch-a')).toBe(true);
    expect(restricted.isEligibleForBranch('branch-b')).toBe(false);

    expect(() =>
      MerchantAccount.create({
        organizationId: 'org-1',
        provider: GatewayProviderCode.FAKE,
        displayName: 'Invalid',
        environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
        credentialSecretRef: CredentialSecretRef.create('ORG_INVALID'),
        branchEligibilityMode: BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES,
        allowedBranchIds: ['branch-a'],
        now: NOW,
      }),
    ).toThrow(InvalidPaymentDataError);

    expect(() =>
      PaymentRoutingPolicy.createBranchPolicy({
        organizationId: 'org-1',
        branchId: 'branch-a',
        configurationMode: 'INHERIT',
        selectionMode: ROUTING_SELECTION_MODE.BOTH,
        entries: [
          RoutingEntry.create({
            merchantAccountId: 'acc1',
            priority: 1,
            customerSelectable: true,
            automaticEligible: true,
            enabled: true,
          }),
        ],
        now: NOW,
      }),
    ).toThrow(InvalidPaymentDataError);
  });

  it('ranks candidates deterministically by health tier then priority, excluding open circuits', () => {
    const accA = buildAccount('acca');
    const accB = buildAccount('accb');
    const accC = buildAccount('accc');

    const candidates = GatewayRoutingPolicy.filterEligibleCandidates({
      branchId: 'branch-1',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      candidates: [
        {
          entry: RoutingEntry.create({
            merchantAccountId: accA.id,
            priority: 1,
            customerSelectable: true,
            automaticEligible: true,
            enabled: true,
          }),
          account: accA,
          health: {
            status: GATEWAY_HEALTH_STATUS.UNHEALTHY,
            circuitOpenUntil: new Date(NOW.getTime() + 60_000),
          },
          supportsInitiation: true,
          supportsCurrency: true,
          credentialAvailable: true,
        },
        {
          entry: RoutingEntry.create({
            merchantAccountId: accB.id,
            priority: 2,
            customerSelectable: true,
            automaticEligible: true,
            enabled: true,
          }),
          account: accB,
          health: { status: GATEWAY_HEALTH_STATUS.DEGRADED, circuitOpenUntil: null },
          supportsInitiation: true,
          supportsCurrency: true,
          credentialAvailable: true,
        },
        {
          entry: RoutingEntry.create({
            merchantAccountId: accC.id,
            priority: 10,
            customerSelectable: false,
            automaticEligible: true,
            enabled: true,
          }),
          account: accC,
          health: { status: GATEWAY_HEALTH_STATUS.HEALTHY, circuitOpenUntil: null },
          supportsInitiation: true,
          supportsCurrency: true,
          credentialAvailable: true,
        },
      ],
    });

    const chosen = GatewayRoutingPolicy.selectForAttempt({
      selectionMode: ROUTING_SELECTION_MODE.BOTH,
      eligibleCandidates: candidates,
      isFallbackAttempt: false,
      now: NOW,
    });
    expect(chosen.candidate.account.id).toBe('accc');
    expect(chosen.decisionMode).toBe(ROUTING_DECISION_MODE.AUTOMATIC);

    // Non-customerSelectable option must be rejected.
    expect(() =>
      GatewayRoutingPolicy.selectForAttempt({
        selectionMode: ROUTING_SELECTION_MODE.BOTH,
        eligibleCandidates: candidates,
        selectedMerchantAccountId: 'accc',
        isFallbackAttempt: false,
        now: NOW,
      }),
    ).toThrow(RoutingOptionNotAllowedError);

    // Empty override fails closed.
    expect(() =>
      GatewayRoutingPolicy.selectForAttempt({
        selectionMode: ROUTING_SELECTION_MODE.AUTOMATIC,
        eligibleCandidates: [],
        isFallbackAttempt: false,
        now: NOW,
      }),
    ).toThrow(RoutingNoEligibleGatewayError);
  });
});

describe('Refund Aggregate Invariants', () => {
  function createRefund(): Refund {
    return Refund.request({
      id: new UniqueId('rfd-1'),
      organizationId: 'org-1',
      branchId: 'branch-1',
      orderId: 'order-1',
      paymentId: 'pay-1',
      paymentAttemptId: 'att-1',
      provider: GatewayProviderCode.FAKE,
      merchantAccountId: 'acct-1',
      providerTransactionId: 'tx-1',
      sourceType: REFUND_SOURCE_TYPE.MANUAL_REQUEST,
      amount: PaymentMoney.fromPositiveToman(100_000),
      idempotencyKey: IdempotencyKey.create('rfd-idem-1'),
      requestFingerprint: 'rfd-fp-1',
      reason: 'Customer complaint',
      requestedByUserId: 'staff-1',
      requestedByActorType: PAYMENT_ACTOR_TYPE.STAFF,
      now: NOW,
    });
  }

  it('requires manager approval before execution or manual handling', () => {
    const refund = createRefund();
    expect(refund.reservesCapacity()).toBe(true);
    expect(() => refund.startExecution(NOW)).toThrow(RefundApprovalRequiredError);
    expect(() =>
      refund.requireManualHandling({
        reason: 'No API refund',
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        now: NOW,
      }),
    ).toThrow(RefundApprovalRequiredError);

    refund.approve({
      managerUserId: 'mgr-1',
      note: 'Approved',
      now: NOW,
    });
    expect(refund.status).toBe(REFUND_STATUS.APPROVED);

    refund.requireManualHandling({
      reason: 'Provider unsupported',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: NOW,
    });
    expect(refund.status).toBe(REFUND_STATUS.MANUAL_ACTION_REQUIRED);

    refund.completeManually({
      managerUserId: 'mgr-1',
      manualReference: 'BANK-REF-99',
      now: NOW,
    });
    expect(refund.status).toBe(REFUND_STATUS.SUCCEEDED);

    // Rejected transition from terminal SUCCEEDED.
    expect(() =>
      refund.markFailed({
        failureCode: 'ERR',
        now: NOW,
      }),
    ).toThrow(RefundStateTransitionNotAllowedError);
  });

  it('releases capacity on rejection and supports reopening FAILED refund', () => {
    const r1 = createRefund();
    r1.reject({ managerUserId: 'mgr-1', reason: 'Denied', now: NOW });
    expect(r1.reservesCapacity()).toBe(false);

    const r2 = createRefund();
    r2.approve({ managerUserId: 'mgr-1', now: NOW });
    r2.startExecution(NOW);
    r2.markFailed({ failureCode: 'TEMP', now: NOW });
    expect(r2.reservesCapacity()).toBe(false);
    r2.reopenForRetry({ managerUserId: 'mgr-1', now: NOW });
    expect(r2.status).toBe(REFUND_STATUS.APPROVED);
    expect(r2.reservesCapacity()).toBe(true);
  });
});
