import { describe, expect, it } from 'vitest';

import { UniqueId } from '../../../shared/domain/value-objects/unique-id.vo.js';
import { MerchantAccount } from './entities/merchant-account.entity.js';
import { PaymentInitiationOperation } from './entities/payment-initiation-operation.entity.js';
import { PaymentRoutingPolicy } from './entities/payment-routing-policy.entity.js';
import { Payment } from './entities/payment.entity.js';
import { Refund } from './entities/refund.entity.js';
import {
  InvalidPaymentDataError,
  MerchantAccountCredentialRefLockedError,
  PaymentAlreadySettledError,
  PaymentAttemptBlockedError,
  PaymentCalculationOverflowError,
  PaymentSettlementMismatchError,
  PaymentStateTransitionNotAllowedError,
  RefundApprovalRequiredError,
  RefundExceedsRefundableAmountError,
  RefundStateTransitionNotAllowedError,
  RoutingNoEligibleGatewayError,
  RoutingOptionNotAllowedError,
} from './errors/payment-domain.errors.js';
import { CancelledOrderRefundPolicy } from './policies/cancelled-order-refund.policy.js';
import { GatewayRoutingPolicy } from './policies/gateway-routing.policy.js';
import { RefundCapacityPolicy } from './policies/refund-capacity.policy.js';
import {
  BRANCH_ELIGIBILITY_MODE,
  GATEWAY_HEALTH_STATUS,
  MERCHANT_ACCOUNT_ENVIRONMENT,
  MERCHANT_ACCOUNT_STATUS,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_INITIATION_STATUS,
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
import {
  computeLegacyPaymentInitiationFingerprintV1,
  computePaymentInitiationFingerprintV2,
  matchesInitiationFingerprint,
} from './value-objects/payment-initiation-fingerprint.vo.js';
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
    expect(PaymentMoney.fromBigIntToman(a.toBigInt(), 'test').equals(a)).toBe(
      true,
    );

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
    expect(
      PaymentDeadline.create(EXPIRES_AT, NOW).isExpired(AFTER_EXPIRY),
    ).toBe(true);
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
      credentialSecretRef: CredentialSecretRef.create(
        `ORG_${id.toUpperCase()}`,
      ),
      branchEligibilityMode: mode,
      allowedBranchIds: allowed,
      status: MERCHANT_ACCOUNT_STATUS.ACTIVE,
      now: NOW,
    });
  }

  it('enforces central Organization ownership and branch eligibility rules', () => {
    const restricted = buildAccount(
      'acc1',
      BRANCH_ELIGIBILITY_MODE.SELECTED_BRANCHES,
      ['branch-a'],
    );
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
          health: {
            status: GATEWAY_HEALTH_STATUS.DEGRADED,
            circuitOpenUntil: null,
          },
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
          health: {
            status: GATEWAY_HEALTH_STATUS.HEALTHY,
            circuitOpenUntil: null,
          },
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
    expect(() => refund.startExecution(NOW)).toThrow(
      RefundApprovalRequiredError,
    );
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

  it('reopens EXPIRED/FAILED/CANCELLED Payment for new attempt, records EXCESS_SETTLED on second capture, and isolates two refund buckets', () => {
    const payment = createTestPayment();
    const att1 = payment.startAttempt({
      attemptId: new UniqueId('att-reopen-1'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-r1',
      now: NOW,
    });
    payment.markAttemptInitiationPending(att1.id, NOW);
    payment.markAttemptAwaitingCustomer({
      attemptId: att1.id,
      providerTransactionId: 'tx-r1',
      redirectUrl: 'https://fake.local/r1',
      now: NOW,
    });

    // Fail definitively and expire Payment.
    payment.recordAttemptFailed({
      attemptId: att1.id,
      failureCode: 'CANCELLED_AT_BANK',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      now: NOW,
    });
    payment.expire(AFTER_EXPIRY);
    expect(payment.status).toBe(PAYMENT_STATUS.EXPIRED);

    // Reopen EXPIRED Payment with fresh deadline under Option A.
    const refreshedExpiry = new Date(AFTER_EXPIRY.getTime() + 900_000);
    payment.reopenForNewAttempt({
      expiresAt: refreshedExpiry,
      actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
      actorUserId: 'cust-1',
      now: AFTER_EXPIRY,
    });
    expect(payment.status).toBe(PAYMENT_STATUS.PENDING);
    expect(payment.expiresAt.getTime()).toBe(refreshedExpiry.getTime());

    // Start second attempt and settle it first -> att-reopen-2 is authoritative winner.
    const att2 = payment.startAttempt({
      attemptId: new UniqueId('att-reopen-2'),
      merchantAccountId: 'acct-2',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-r2',
      now: AFTER_EXPIRY,
    });
    payment.markAttemptInitiationPending(att2.id, AFTER_EXPIRY);
    const firstWin = payment.recordAttemptSucceeded({
      attemptId: att2.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: 'acct-2',
        amount: PaymentMoney.fromPositiveToman(250_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'tx-r2',
        }),
        verifiedAt: AFTER_EXPIRY,
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(firstWin.becameSettled).toBe(true);
    expect(firstWin.excessSettled).toBe(false);
    expect(payment.succeededAttemptId).toBe(att2.id);

    // Now late independent verified capture on att-reopen-1 must become EXCESS_SETTLED (not overwrite winner!).
    const secondLateCapture = payment.recordAttemptSucceeded({
      attemptId: att1.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: 'acct-1',
        amount: PaymentMoney.fromPositiveToman(250_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'tx-r1',
        }),
        verifiedAt: new Date(AFTER_EXPIRY.getTime() + 60_000),
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(secondLateCapture.becameSettled).toBe(false);
    expect(secondLateCapture.excessSettled).toBe(true);
    expect(att1.status).toBe(PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED);
    expect(payment.succeededAttemptId).toBe(att2.id);

    // Two-bucket isolation: Bucket 1 full capacity = 250_000, Bucket 2 = 250_000 independently.
    expect(
      RefundCapacityPolicy.computeNormalRemainingCapacity({
        payment,
        reservedNonExcessBigInt: 0n,
      }).amountInToman,
    ).toBe(250_000);
    expect(
      RefundCapacityPolicy.computeExcessAttemptRemainingCapacity({
        attempt: att1,
        reservedExcessBigInt: 0n,
      }).amountInToman,
    ).toBe(250_000);

    RefundCapacityPolicy.assertNormalRefundFitsCapacity({
      payment,
      requestedAmount: PaymentMoney.fromPositiveToman(250_000),
      reservedNonExcessBigInt: 0n,
    });
    expect(() =>
      RefundCapacityPolicy.assertExcessRefundFitsCapacity({
        attempt: att1,
        requestedAmount: PaymentMoney.fromPositiveToman(250_001),
        reservedExcessBigInt: 0n,
      }),
    ).toThrow(RefundExceedsRefundableAmountError);

    // Completing Bucket 2 excess refund reduces att1 excess capacity without touching Payment.refundedAmount!
    payment.applyExcessRefundCompleted({
      attemptId: att1.id,
      refundedDelta: PaymentMoney.fromPositiveToman(250_000),
      now: new Date(AFTER_EXPIRY.getTime() + 120_000),
    });
    expect(att1.refundedAmount.amountInToman).toBe(250_000);
    expect(payment.refundedAmount.amountInToman).toBe(0);
  });

  it('recovers late verified settlement after prior attempt failure in PENDING, pending Attempt 2, active Attempt 2, double settlement, and duplicate replay', () => {
    const buildFailedAttemptOne = () => {
      const payment = createTestPayment();
      const att1 = payment.startAttempt({
        attemptId: new UniqueId('att-p3-1'),
        merchantAccountId: 'acct-1',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
        callbackTokenHash: 'hash-p3-1',
        now: NOW,
      });
      payment.markAttemptInitiationPending(att1.id, NOW);
      payment.markAttemptAwaitingCustomer({
        attemptId: att1.id,
        providerTransactionId: 'tx-p3-1',
        redirectUrl: 'https://fake.local/p3-1',
        now: NOW,
      });
      payment.recordAttemptFailed({
        attemptId: att1.id,
        failureCode: 'GATEWAY_TIMEOUT',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
        now: new Date(NOW.getTime() + 10_000),
      });
      expect(payment.status).toBe(PAYMENT_STATUS.PENDING);
      expect(att1.status).toBe(PAYMENT_ATTEMPT_STATUS.FAILED);
      return { payment, att1 };
    };

    const makeEvidence = (
      merchantAccountId: string,
      txId: string,
      verifiedAt = new Date(NOW.getTime() + 20_000),
    ) => ({
      provider: GatewayProviderCode.FAKE,
      merchantAccountId,
      amount: PaymentMoney.fromPositiveToman(250_000),
      transactionRef: ProviderTransactionRef.create({
        providerTransactionId: txId,
      }),
      verifiedAt,
    });

    // 1. Attempt 1 fails, Attempt 2 has not started (Payment is PENDING), Attempt 1 later verifies SUCCEEDED.
    {
      const { payment, att1 } = buildFailedAttemptOne();
      const outcome = payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(outcome).toEqual({
        becameSettled: true,
        excessSettled: false,
        lateSettlement: true,
      });
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
      expect(payment.succeededAttemptId).toBe(att1.id);
      expect(payment.lateSettlement).toBe(true);
      expect(att1.status).toBe(PAYMENT_ATTEMPT_STATUS.SUCCEEDED);
      expect(att1.lateSettlement).toBe(true);
    }

    // 2a. Attempt 1 fails, Attempt 2 is CREATED (unsent pending), Attempt 1 later verifies SUCCEEDED.
    {
      const { payment, att1 } = buildFailedAttemptOne();
      const att2 = payment.startAttempt({
        attemptId: new UniqueId('att-p3-2-created'),
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
        callbackTokenHash: 'hash-p3-2',
        now: new Date(NOW.getTime() + 15_000),
      });
      const outcome = payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(outcome.becameSettled).toBe(true);
      expect(outcome.lateSettlement).toBe(true);
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
      expect(payment.succeededAttemptId).toBe(att1.id);
      expect(att1.status).toBe(PAYMENT_ATTEMPT_STATUS.SUCCEEDED);
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.CANCELLED);
    }

    // 2b. Attempt 1 fails, Attempt 2 is INITIATION_PENDING, Attempt 1 later verifies SUCCEEDED.
    {
      const { payment, att1 } = buildFailedAttemptOne();
      const att2 = payment.startAttempt({
        attemptId: new UniqueId('att-p3-2-init'),
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
        callbackTokenHash: 'hash-p3-2',
        now: new Date(NOW.getTime() + 15_000),
      });
      payment.markAttemptInitiationPending(
        att2.id,
        new Date(NOW.getTime() + 15_000),
      );
      const outcome = payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(outcome.becameSettled).toBe(true);
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
      expect(att1.status).toBe(PAYMENT_ATTEMPT_STATUS.SUCCEEDED);
      // Must preserve INITIATION_PENDING rather than corrupting active outbound attempt.
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING);

      // Even if INITIATION_PENDING Attempt 2 later verifies after deadline -> EXCESS_SETTLED!
      const delayedExcess = payment.recordAttemptSucceeded({
        attemptId: att2.id,
        evidence: makeEvidence('acct-2', 'tx-p3-2', AFTER_EXPIRY),
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      });
      expect(delayedExcess.excessSettled).toBe(true);
      expect(delayedExcess.lateSettlement).toBe(true);
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED);
    }

    // 3. Attempt 1 fails, Attempt 2 is AWAITING_CUSTOMER (processing), Attempt 1 later verifies SUCCEEDED,
    // and losing Attempt 2 transitions (FAILED / UNKNOWN / EXPIRED) never downgrade settled Payment!
    {
      const { payment, att1 } = buildFailedAttemptOne();
      const att2 = payment.startAttempt({
        attemptId: new UniqueId('att-p3-2-proc'),
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
        callbackTokenHash: 'hash-p3-2',
        now: new Date(NOW.getTime() + 15_000),
      });
      payment.markAttemptInitiationPending(
        att2.id,
        new Date(NOW.getTime() + 15_000),
      );
      payment.markAttemptAwaitingCustomer({
        attemptId: att2.id,
        providerTransactionId: 'tx-p3-2',
        redirectUrl: 'https://fake.local/p3-2',
        now: new Date(NOW.getTime() + 16_000),
      });

      const win1 = payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(win1).toEqual({
        becameSettled: true,
        excessSettled: false,
        lateSettlement: true,
      });
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
      expect(payment.succeededAttemptId).toBe(att1.id);
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER);

      // Unknown escalation on Attempt 2 must NOT move SUCCEEDED Payment to REQUIRES_RECONCILIATION.
      payment.recordAttemptUnknown({
        attemptId: att2.id,
        reasonCode: 'STALE_IN_FLIGHT_ATTEMPT',
        nextReconcileAt: new Date(NOW.getTime() + 60_000),
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        now: new Date(NOW.getTime() + 30_000),
      });
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.UNKNOWN);
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);

      // Subsequent inquiry expiration on Attempt 2 must NOT overwrite SUCCEEDED Payment with EXPIRED.
      payment.recordAttemptExpiredAfterInquiry({
        attemptId: att2.id,
        now: AFTER_EXPIRY,
      });
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.EXPIRED);
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    }

    // 3b. Sibling recordAttemptFailed on SUCCEEDED Payment keeps Payment SUCCEEDED.
    {
      const { payment, att1 } = buildFailedAttemptOne();
      const att2 = payment.startAttempt({
        attemptId: new UniqueId('att-p3-2-fail'),
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
        callbackTokenHash: 'hash-p3-2',
        now: new Date(NOW.getTime() + 15_000),
      });
      payment.markAttemptInitiationPending(
        att2.id,
        new Date(NOW.getTime() + 15_000),
      );
      payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      payment.recordAttemptFailed({
        attemptId: att2.id,
        failureCode: 'DECLINED',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
        now: AFTER_EXPIRY,
      });
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.FAILED);
      expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    }

    // 4 & 5. Both attempts settle + idempotent duplicate notifications on both Attempts.
    {
      const { payment, att1 } = buildFailedAttemptOne();
      const att2 = payment.startAttempt({
        attemptId: new UniqueId('att-p3-2-both'),
        merchantAccountId: 'acct-2',
        provider: GatewayProviderCode.FAKE,
        routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC_FALLBACK,
        callbackTokenHash: 'hash-p3-2',
        now: new Date(NOW.getTime() + 15_000),
      });
      payment.markAttemptInitiationPending(
        att2.id,
        new Date(NOW.getTime() + 15_000),
      );
      payment.markAttemptAwaitingCustomer({
        attemptId: att2.id,
        providerTransactionId: 'tx-p3-2',
        redirectUrl: 'https://fake.local/p3-2',
        now: new Date(NOW.getTime() + 16_000),
      });

      const first = payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(first.becameSettled).toBe(true);
      expect(att1.status).toBe(PAYMENT_ATTEMPT_STATUS.SUCCEEDED);

      const dup1 = payment.recordAttemptSucceeded({
        attemptId: att1.id,
        evidence: makeEvidence('acct-1', 'tx-p3-1'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(dup1).toEqual({
        becameSettled: false,
        excessSettled: false,
        lateSettlement: true,
      });

      const second = payment.recordAttemptSucceeded({
        attemptId: att2.id,
        evidence: makeEvidence('acct-2', 'tx-p3-2'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(second.becameSettled).toBe(false);
      expect(second.excessSettled).toBe(true);
      expect(att2.status).toBe(PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED);

      const dup2 = payment.recordAttemptSucceeded({
        attemptId: att2.id,
        evidence: makeEvidence('acct-2', 'tx-p3-2'),
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      });
      expect(dup2.becameSettled).toBe(false);
      expect(dup2.excessSettled).toBe(false);
      expect(payment.succeededAttemptId).toBe(att1.id);
      expect(payment.getExcessSettledAttempts().map((a) => a.id)).toEqual([
        att2.id,
      ]);
    }
  });

  it('Phase 5 (PAY-HIGH-01): reopens overdue PENDING Payment without scheduler, protects active processing, and preserves customer vs manager cancellation distinction', () => {
    // 1. Overdue PENDING after prior failed attempt reopens cleanly before expiration job runs.
    const payment = createTestPayment();
    const att1 = payment.startAttempt({
      attemptId: new UniqueId('att-overdue-1'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-o1',
      now: NOW,
    });
    payment.markAttemptInitiationPending(att1.id, NOW);
    payment.recordAttemptFailed({
      attemptId: att1.id,
      failureCode: 'DECLINED',
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      now: new Date(NOW.getTime() + 10_000),
    });
    expect(payment.status).toBe(PAYMENT_STATUS.PENDING);

    // Non-expired PENDING cannot be reopened yet.
    expect(() =>
      payment.reopenForNewAttempt({
        expiresAt: new Date(EXPIRES_AT.getTime() + 900_000),
        actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
        actorUserId: 'cust-1',
        now: new Date(NOW.getTime() + 20_000),
      }),
    ).toThrow(PaymentStateTransitionNotAllowedError);

    // Once deadline passes (still PENDING in DB because cron has not run), reopen succeeds and preserves EXPIRED -> PENDING history!
    const refreshedExpiry = new Date(AFTER_EXPIRY.getTime() + 900_000);
    payment.reopenForNewAttempt({
      expiresAt: refreshedExpiry,
      actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
      actorUserId: 'cust-1',
      now: AFTER_EXPIRY,
    });
    expect(payment.status).toBe(PAYMENT_STATUS.PENDING);
    expect(payment.expiresAt.getTime()).toBe(refreshedExpiry.getTime());
    const transitions = payment.statusHistory.map(
      (h) => `${h.fromStatus ?? 'NULL'}->${h.toStatus}`,
    );
    expect(transitions).toContain('PENDING->EXPIRED');
    expect(transitions).toContain('EXPIRED->PENDING');

    const att2 = payment.startAttempt({
      attemptId: new UniqueId('att-overdue-2'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-o2',
      now: AFTER_EXPIRY,
    });
    payment.markAttemptInitiationPending(att2.id, AFTER_EXPIRY);
    payment.markAttemptAwaitingCustomer({
      attemptId: att2.id,
      providerTransactionId: 'tx-o2',
      redirectUrl: 'https://fake.local/o2',
      now: AFTER_EXPIRY,
    });

    // Active AWAITING_CUSTOMER attempt blocks both expire() and reopenForNewAttempt() even past new deadline.
    const wayLater = new Date(refreshedExpiry.getTime() + 60_000);
    expect(() => payment.expire(wayLater)).toThrow(
      PaymentStateTransitionNotAllowedError,
    );
    expect(() =>
      payment.reopenForNewAttempt({
        expiresAt: new Date(wayLater.getTime() + 900_000),
        actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
        actorUserId: 'cust-1',
        now: wayLater,
      }),
    ).toThrow(PaymentAttemptBlockedError);

    // 2. Customer cancellation MAY be reopened by customer, whereas Organization Manager cancellation CANNOT be reopened by customer.
    const customerCancelled = createTestPayment();
    customerCancelled.cancel({
      actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
      actorUserId: 'cust-1',
      reason: 'Changed mind temporarily',
      now: NOW,
    });
    customerCancelled.reopenForNewAttempt({
      expiresAt: EXPIRES_AT,
      actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
      actorUserId: 'cust-1',
      now: new Date(NOW.getTime() + 5_000),
    });
    expect(customerCancelled.status).toBe(PAYMENT_STATUS.PENDING);

    const managerCancelled = createTestPayment();
    managerCancelled.cancel({
      actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      actorUserId: 'mgr-1',
      reason: 'Suspended by finance review',
      now: NOW,
    });
    expect(() =>
      managerCancelled.reopenForNewAttempt({
        expiresAt: EXPIRES_AT,
        actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
        actorUserId: 'cust-1',
        now: new Date(NOW.getTime() + 5_000),
      }),
    ).toThrow(PaymentStateTransitionNotAllowedError);
  });

  it('Phase 6 (PAY-CRIT-03): tracks PROCESSING stale lease, prevents blind retry after crash, and supports exclusive inquiry lease', () => {
    const refund = Refund.request({
      id: new UniqueId('rfd-p6-1'),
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
      idempotencyKey: IdempotencyKey.create('rfd-p6-key-1'),
      requestFingerprint: 'fp-p6-1',
      reason: 'Customer return',
      requestedByUserId: 'staff-1',
      requestedByActorType: PAYMENT_ACTOR_TYPE.STAFF,
      now: NOW,
    });
    refund.approve({ managerUserId: 'mgr-1', now: NOW });
    refund.startExecution(NOW, 120);

    expect(refund.status).toBe(REFUND_STATUS.PROCESSING);
    expect(refund.nextReconcileAt?.getTime()).toBe(NOW.getTime() + 120_000);
    expect(
      refund.isStaleProcessing(new Date(NOW.getTime() + 60_000), NOW),
    ).toBe(false);
    expect(
      refund.isStaleProcessing(new Date(NOW.getTime() + 120_000), NOW),
    ).toBe(true);

    // Cannot reset back to APPROVED once PROCESSING started (must inquire / escalate to UNKNOWN!).
    expect(() =>
      refund.reopenForRetry({ managerUserId: 'mgr-1', now: AFTER_EXPIRY }),
    ).toThrow(RefundStateTransitionNotAllowedError);

    // Escalate stale PROCESSING -> UNKNOWN while reserving capacity; claimInquiryLease pushes schedule without bumping reconcileAttempts.
    refund.markUnknown({
      reasonCode: 'STALE_REFUND_PROCESSING',
      nextReconcileAt: AFTER_EXPIRY,
      now: AFTER_EXPIRY,
    });
    expect(refund.status).toBe(REFUND_STATUS.UNKNOWN);
    expect(refund.reconcileAttempts).toBe(0);
    expect(refund.reservesCapacity()).toBe(true);

    const leaseUntil = new Date(AFTER_EXPIRY.getTime() + 60_000);
    refund.claimInquiryLease(leaseUntil, AFTER_EXPIRY);
    expect(refund.nextReconcileAt?.getTime()).toBe(leaseUntil.getTime());
    expect(refund.reconcileAttempts).toBe(0);
  });

  it('Phase 9: escalates exhausted UNKNOWN Payment and Refund to manual review without treating as FAILED and permits late recovery', () => {
    // 1. PaymentAttempt repeated UNKNOWN -> MANUAL_REVIEW_REQUIRED -> late SUCCEEDED recovery.
    const payment = createTestPayment();
    const att = payment.startAttempt({
      attemptId: new UniqueId('att-p9-1'),
      merchantAccountId: 'acct-1',
      provider: GatewayProviderCode.FAKE,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-p9',
      now: NOW,
    });
    payment.markAttemptInitiationPending(att.id, NOW);
    payment.recordAttemptUnknown({
      attemptId: att.id,
      reasonCode: 'TIMEOUT',
      nextReconcileAt: new Date(NOW.getTime() + 60_000),
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: NOW,
    });
    expect(att.reconcileAttempts).toBe(0);

    for (let i = 1; i <= 7; i += 1) {
      payment.recordAttemptUnknown({
        attemptId: att.id,
        reasonCode: 'STILL_UNKNOWN',
        nextReconcileAt: new Date(NOW.getTime() + (i + 1) * 60_000),
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        now: new Date(NOW.getTime() + i * 60_000),
      });
    }
    expect(att.reconcileAttempts).toBe(7);
    expect(att.status).toBe(PAYMENT_ATTEMPT_STATUS.UNKNOWN);

    const escalatedAt = new Date(NOW.getTime() + 600_000);
    payment.escalateAttemptToManualReview({
      attemptId: att.id,
      reasonCode: 'PROVIDER_UNREACHABLE',
      reasonMessage: 'Retry limit exhausted',
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: escalatedAt,
    });
    expect(att.status).toBe(PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED);
    expect(att.reconcileAttempts).toBe(8);
    expect(att.nextReconcileAt).toBeNull();
    expect(att.manualReviewRequiredAt?.getTime()).toBe(escalatedAt.getTime());
    expect(att.escalationReason).toBe('PROVIDER_UNREACHABLE');
    expect(payment.status).toBe(PAYMENT_STATUS.REQUIRES_RECONCILIATION);
    expect(payment.status).not.toBe(PAYMENT_STATUS.FAILED);

    // Late verified settlement succeeds cleanly from MANUAL_REVIEW_REQUIRED!
    const lateWin = payment.recordAttemptSucceeded({
      attemptId: att.id,
      evidence: {
        provider: GatewayProviderCode.FAKE,
        merchantAccountId: 'acct-1',
        amount: PaymentMoney.fromPositiveToman(250_000),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: 'tx-p9-late',
        }),
        verifiedAt: new Date(escalatedAt.getTime() + 60_000),
      },
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
    });
    expect(lateWin.becameSettled).toBe(true);
    expect(payment.status).toBe(PAYMENT_STATUS.SUCCEEDED);
    expect(att.status).toBe(PAYMENT_ATTEMPT_STATUS.SUCCEEDED);
    expect(att.manualReviewRequiredAt?.getTime()).toBe(escalatedAt.getTime());

    // 2. Refund UNKNOWN exhaustion -> MANUAL_ACTION_REQUIRED -> late provider SUCCEEDED.
    const refund = Refund.request({
      id: new UniqueId('rfd-p9-1'),
      organizationId: 'org-1',
      branchId: 'branch-1',
      orderId: 'order-1',
      paymentId: 'pay-1',
      paymentAttemptId: 'att-1',
      provider: GatewayProviderCode.FAKE,
      merchantAccountId: 'acct-1',
      providerTransactionId: 'tx-1',
      sourceType: REFUND_SOURCE_TYPE.MANUAL_REQUEST,
      amount: PaymentMoney.fromPositiveToman(50_000),
      idempotencyKey: IdempotencyKey.create('rfd-p9-key-1'),
      requestFingerprint: 'fp-p9',
      reason: 'Timeout test',
      requestedByUserId: 'staff-1',
      requestedByActorType: PAYMENT_ACTOR_TYPE.STAFF,
      now: NOW,
    });
    refund.approve({ managerUserId: 'mgr-1', now: NOW });
    refund.startExecution(NOW, 120);
    refund.markUnknown({
      reasonCode: 'TIMEOUT',
      nextReconcileAt: new Date(NOW.getTime() + 60_000),
      now: NOW,
    });
    refund.escalateUnknownToManualHandling({
      reasonCode: 'MAX_RETRY',
      reasonMessage: 'Exhausted',
      now: escalatedAt,
    });
    expect(refund.status).toBe(REFUND_STATUS.MANUAL_ACTION_REQUIRED);
    expect(refund.nextReconcileAt).toBeNull();
    expect(refund.reservesCapacity()).toBe(true);

    refund.markSucceeded({
      providerRefundReference: 'rfd-p9-late-ref',
      now: new Date(escalatedAt.getTime() + 120_000),
    });
    expect(refund.status).toBe(REFUND_STATUS.SUCCEEDED);
  });

  it('enforces CancelledOrderRefundPolicy, PaymentInitiationOperation lifecycle, and MerchantAccount credential immutability', () => {
    const branchDecision = CancelledOrderRefundPolicy.evaluate({
      cancellationCategory: 'BRANCH_REJECTED',
      remainingRefundableAmount: PaymentMoney.fromPositiveToman(180_000),
    });
    expect(branchDecision.sourceType).toBe(
      REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
    );
    expect(branchDecision.requiresPolicyRatification).toBe(true);

    const customerDecision = CancelledOrderRefundPolicy.evaluate({
      cancellationCategory: 'CUSTOMER_REQUESTED',
      remainingRefundableAmount: PaymentMoney.fromPositiveToman(180_000),
    });
    expect(customerDecision.sourceType).toBe(
      REFUND_SOURCE_TYPE.CANCELLED_ORDER_SETTLEMENT,
    );
    expect(customerDecision.requiresPolicyRatification).toBe(true);

    // Initiation fingerprint V2 & V1 check.
    const fpV2 = computePaymentInitiationFingerprintV2({
      organizationId: 'org-1',
      orderId: 'order-1',
      customerId: 'cust-1',
      selectedMerchantAccountId: null,
      allowAutomaticFallback: true,
    });
    expect(
      matchesInitiationFingerprint({
        storedFingerprint: fpV2,
        fingerprintVersion: 2,
        request: {
          organizationId: 'org-1',
          orderId: 'order-1',
          customerId: 'cust-1',
          selectedMerchantAccountId: null,
          allowAutomaticFallback: false,
        },
      }),
    ).toBe(false);

    const fpV1 = computeLegacyPaymentInitiationFingerprintV1({
      orderId: 'order-1',
      customerId: 'cust-1',
      selectedMerchantAccountId: null,
    });
    expect(
      matchesInitiationFingerprint({
        storedFingerprint: fpV1,
        fingerprintVersion: 1,
        request: {
          organizationId: 'org-1',
          orderId: 'order-1',
          customerId: 'cust-1',
          selectedMerchantAccountId: null,
          allowAutomaticFallback: true,
        },
      }),
    ).toBe(true);

    // PaymentInitiationOperation state transitions & lease check.
    const op = PaymentInitiationOperation.start({
      organizationId: 'org-1',
      orderId: 'order-1',
      customerId: 'cust-1',
      paymentId: 'pay-1',
      idempotencyKey: IdempotencyKey.create('init-op-1'),
      requestFingerprint: fpV2,
      leaseOwner: 'worker-1',
      leaseExpiresAt: new Date(NOW.getTime() + 30_000),
      replayExpiresAt: new Date(NOW.getTime() + 86_400_000),
      now: NOW,
    });
    expect(op.isLeaseExpired(NOW)).toBe(false);
    expect(op.isLeaseExpired(new Date(NOW.getTime() + 30_000))).toBe(true);
    op.extendForAttempt({
      attemptId: 'att-1',
      leaseOwner: 'worker-1',
      leaseExpiresAt: new Date(NOW.getTime() + 60_000),
      now: NOW,
    });
    op.markCompleted({
      finalAttemptId: 'att-1',
      outcomeCode: 'AWAITING_CUSTOMER',
      now: NOW,
    });
    expect(op.status).toBe(PAYMENT_INITIATION_STATUS.COMPLETED);

    // MerchantAccount credentialSecretRef immutability & historical deactivated usability.
    const account = MerchantAccount.create({
      organizationId: 'org-1',
      provider: GatewayProviderCode.FAKE,
      displayName: 'Org Primary',
      environment: MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      credentialSecretRef: CredentialSecretRef.create('ORG_PRIMARY'),
      now: NOW,
    });
    expect(() =>
      account.update({
        credentialSecretRef: CredentialSecretRef.create('ORG_NEW_REF'),
        hasExistingTransactions: true,
        now: NOW,
      }),
    ).toThrow(MerchantAccountCredentialRefLockedError);

    account.deactivate(NOW);
    expect(account.status).toBe(MERCHANT_ACCOUNT_STATUS.INACTIVE);
    expect(account.isUsableForHistoricalOperations()).toBe(true);

    // Phase 10 (PAY-HIGH-06): credential version rotation & historical pinning on Attempt and Refund.
    expect(account.activeCredentialVersion).toBe(1);
    expect(() =>
      account.rotateCredentialVersion({ nextVersion: 1, now: NOW }),
    ).toThrow(InvalidPaymentDataError);
    expect(() =>
      account.rotateCredentialVersion({ nextVersion: 0, now: NOW }),
    ).toThrow(InvalidPaymentDataError);
    expect(account.rotateCredentialVersion({ now: NOW })).toBe(2);
    expect(account.activeCredentialVersion).toBe(2);

    const pinnedPayment = createTestPayment();
    const pinnedAttempt = pinnedPayment.startAttempt({
      attemptId: new UniqueId('att-pinned-v1'),
      merchantAccountId: account.id,
      provider: GatewayProviderCode.FAKE,
      credentialSecretRef: 'ORG_PRIMARY',
      credentialVersion: 1,
      routingDecisionMode: ROUTING_DECISION_MODE.AUTOMATIC,
      callbackTokenHash: 'hash-pinned-v1',
      now: NOW,
    });
    expect(pinnedAttempt.credentialSecretRef).toBe('ORG_PRIMARY');
    expect(pinnedAttempt.credentialVersion).toBe(1);

    const pinnedRefund = Refund.request({
      organizationId: pinnedPayment.organizationId,
      branchId: pinnedPayment.branchId,
      orderId: pinnedPayment.orderId,
      paymentId: pinnedPayment.id,
      paymentAttemptId: pinnedAttempt.id,
      provider: pinnedAttempt.provider,
      merchantAccountId: pinnedAttempt.merchantAccountId,
      credentialSecretRef: pinnedAttempt.credentialSecretRef,
      credentialVersion: pinnedAttempt.credentialVersion,
      providerTransactionId: 'tx-pinned-v1',
      sourceType: REFUND_SOURCE_TYPE.MANUAL_REQUEST,
      amount: PaymentMoney.fromToman(50_000),
      idempotencyKey: IdempotencyKey.create('rfd-pinned-v1'),
      requestFingerprint: 'fp-pinned-v1',
      requestedByUserId: 'staff-1',
      requestedByActorType: PAYMENT_ACTOR_TYPE.STAFF,
      now: NOW,
    });
    expect(pinnedRefund.credentialSecretRef).toBe('ORG_PRIMARY');
    expect(pinnedRefund.credentialVersion).toBe(1);
  });
});
