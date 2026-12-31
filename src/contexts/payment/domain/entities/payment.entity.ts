import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  InvalidPaymentDataError,
  PaymentAlreadySettledError,
  PaymentAttemptBlockedError,
  PaymentExpiredError,
  PaymentStateTransitionNotAllowedError,
} from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import type { PaymentDomainEvent } from '../events/payment-domain-events.js';
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
  type PaymentActorType,
  type PaymentCurrency,
  type PaymentStatus,
  type RoutingDecisionMode,
} from '../types/payment.types.js';
import type { GatewayProviderCode } from '../value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../value-objects/idempotency-key.vo.js';
import { PaymentDeadline } from '../value-objects/payment-deadline.vo.js';
import { PaymentMoney } from '../value-objects/payment-money.vo.js';
import {
  assertPositiveVersion,
  assertValidPaymentTimestamp,
  normalizeOptionalPaymentText,
  normalizeRequiredPaymentText,
} from '../value-objects/payment-validation.helper.js';
import { PaymentStatusHistoryEntry } from '../value-objects/status-history-entry.vo.js';
import {
  PaymentAttempt,
  type VerifiedSettlementEvidence,
} from './payment-attempt.entity.js';

export interface CreatePaymentInput {
  readonly id?: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly pricingQuoteId: string;
  readonly orderPayableAmount: PaymentMoney;
  readonly gatewayFeeAmount?: PaymentMoney;
  readonly idempotencyKey?: IdempotencyKey | null;
  readonly requestFingerprint?: string | null;
  readonly expiresAt: Date;
  readonly now: Date;
}

export interface ReconstitutePaymentInput {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly pricingQuoteId: string;
  readonly orderPayableAmount: PaymentMoney;
  readonly gatewayFeeAmount: PaymentMoney;
  readonly payableAmount: PaymentMoney;
  readonly refundedAmount: PaymentMoney;
  readonly status: PaymentStatus;
  readonly idempotencyKey: IdempotencyKey | null;
  readonly requestFingerprint: string | null;
  readonly deadline: PaymentDeadline;
  readonly succeededAt: Date | null;
  readonly succeededAttemptId: string | null;
  readonly lateSettlement: boolean;
  readonly attempts: readonly PaymentAttempt[];
  readonly statusHistory: readonly PaymentStatusHistoryEntry[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly version: number;
}

export class Payment extends Entity<UniqueId> {
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _orderId: string;
  private readonly _customerId: string;
  private readonly _pricingQuoteId: string;
  private readonly _orderPayableAmount: PaymentMoney;
  private readonly _gatewayFeeAmount: PaymentMoney;
  private readonly _payableAmount: PaymentMoney;
  private _refundedAmount: PaymentMoney;
  private _status: PaymentStatus;
  private readonly _idempotencyKey: IdempotencyKey | null;
  private readonly _requestFingerprint: string | null;
  private _deadline: PaymentDeadline;
  private _succeededAt: Date | null;
  private _succeededAttemptId: string | null;
  private _lateSettlement: boolean;
  private readonly _attempts: PaymentAttempt[];
  private readonly _statusHistory: PaymentStatusHistoryEntry[];
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private readonly _version: number;
  private readonly _domainEvents: PaymentDomainEvent[] = [];

  private constructor(props: ReconstitutePaymentInput) {
    super(props.id);
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._orderId = props.orderId;
    this._customerId = props.customerId;
    this._pricingQuoteId = props.pricingQuoteId;
    this._orderPayableAmount = props.orderPayableAmount;
    this._gatewayFeeAmount = props.gatewayFeeAmount;
    this._payableAmount = props.payableAmount;
    this._refundedAmount = props.refundedAmount;
    this._status = props.status;
    this._idempotencyKey = props.idempotencyKey;
    this._requestFingerprint = props.requestFingerprint;
    this._deadline = props.deadline;
    this._succeededAt = props.succeededAt;
    this._succeededAttemptId = props.succeededAttemptId;
    this._lateSettlement = props.lateSettlement;
    this._attempts = [...props.attempts];
    this._statusHistory = [...props.statusHistory];
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
    this._version = props.version;
  }

  static create(input: CreatePaymentInput): Payment {
    const id = input.id ?? new UniqueId();
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (!input.orderPayableAmount.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'orderPayableAmount must be positive.',
      );
    }

    const gatewayFeeAmount =
      input.gatewayFeeAmount ??
      PaymentMoney.zero(input.orderPayableAmount.currency);
    const payableAmount = input.orderPayableAmount.add(
      gatewayFeeAmount,
      'payableAmount',
    );
    const deadline = PaymentDeadline.create(input.expiresAt, now);

    const payment = new Payment({
      id,
      organizationId: normalizeRequiredPaymentText(
        input.organizationId,
        'organizationId',
        128,
      ),
      branchId: normalizeRequiredPaymentText(input.branchId, 'branchId', 128),
      orderId: normalizeRequiredPaymentText(input.orderId, 'orderId', 128),
      customerId: normalizeRequiredPaymentText(
        input.customerId,
        'customerId',
        128,
      ),
      pricingQuoteId: normalizeRequiredPaymentText(
        input.pricingQuoteId,
        'pricingQuoteId',
        128,
      ),
      orderPayableAmount: input.orderPayableAmount,
      gatewayFeeAmount,
      payableAmount,
      refundedAmount: PaymentMoney.zero(payableAmount.currency),
      status: PAYMENT_STATUS.PENDING,
      idempotencyKey: input.idempotencyKey ?? null,
      requestFingerprint: input.requestFingerprint
        ? normalizeRequiredPaymentText(
            input.requestFingerprint,
            'requestFingerprint',
            128,
          )
        : null,
      deadline,
      succeededAt: null,
      succeededAttemptId: null,
      lateSettlement: false,
      attempts: [],
      statusHistory: [
        PaymentStatusHistoryEntry.create({
          fromStatus: null,
          toStatus: PAYMENT_STATUS.PENDING,
          changedByActorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
          changedByUserId: input.customerId,
          reason: null,
          occurredAt: now,
        }),
      ],
      createdAt: now,
      updatedAt: now,
      version: 1,
    });

    payment._domainEvents.push({
      eventType: 'payment.created',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: payment._organizationId,
      branchId: payment._branchId,
      orderId: payment._orderId,
      paymentId: payment.id,
      aggregateType: 'Payment',
      aggregateId: payment.id,
      pricingQuoteId: payment._pricingQuoteId,
      payableAmountInToman: payment._payableAmount.amountInToman,
      orderPayableAmountInToman: payment._orderPayableAmount.amountInToman,
      gatewayFeeAmountInToman: payment._gatewayFeeAmount.amountInToman,
      currency: payment._payableAmount.currency,
      expiresAt: payment._deadline.expiresAt,
    });

    return payment;
  }

  static reconstitute(input: ReconstitutePaymentInput): Payment {
    assertPositiveVersion(input.version);
    const expectedPayable = input.orderPayableAmount.add(
      input.gatewayFeeAmount,
      'payableAmount',
    );
    if (!input.payableAmount.equals(expectedPayable)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Persisted payableAmount must equal orderPayableAmount + gatewayFeeAmount.',
      );
    }
    if (input.refundedAmount.isGreaterThan(input.payableAmount)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_EXCEEDS_REFUNDABLE_AMOUNT,
        'Persisted refundedAmount cannot exceed payableAmount.',
      );
    }
    if (!Object.values(PAYMENT_STATUS).includes(input.status)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.INVALID_DATA,
        `Invalid Payment status "${String(input.status)}".`,
      );
    }

    return new Payment(input);
  }

  reopenForNewAttempt(input: {
    readonly expiresAt: Date;
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly reason?: string | null;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');

    if (this.isSettled()) {
      throw new PaymentAlreadySettledError(this.id);
    }

    const blockingAttempt = this.findActiveOrUnknownAttempt();
    if (blockingAttempt) {
      throw new PaymentAttemptBlockedError(this.id, blockingAttempt.status);
    }

    const isOverduePending =
      this._status === PAYMENT_STATUS.PENDING && this._deadline.isExpired(now);

    if (
      !isOverduePending &&
      this._status !== PAYMENT_STATUS.FAILED &&
      this._status !== PAYMENT_STATUS.CANCELLED &&
      this._status !== PAYMENT_STATUS.EXPIRED
    ) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.PENDING,
        `Payment "${this.id}" cannot be reopened from "${this._status}" status.`,
      );
    }

    if (
      this._status === PAYMENT_STATUS.CANCELLED &&
      input.actorType === PAYMENT_ACTOR_TYPE.CUSTOMER
    ) {
      const latestCancellation = [...this._statusHistory]
        .reverse()
        .find((entry) => entry.toStatus === PAYMENT_STATUS.CANCELLED);
      if (
        latestCancellation &&
        latestCancellation.changedByActorType !== PAYMENT_ACTOR_TYPE.CUSTOMER
      ) {
        throw new PaymentStateTransitionNotAllowedError(
          this._status,
          PAYMENT_STATUS.PENDING,
          `Payment "${this.id}" was cancelled by "${latestCancellation.changedByActorType}" and cannot be reopened by customer.`,
        );
      }
    }

    const nextDeadline = PaymentDeadline.create(input.expiresAt, now);
    if (isOverduePending) {
      this.transitionStatus(
        PAYMENT_STATUS.EXPIRED,
        PAYMENT_ACTOR_TYPE.SYSTEM,
        null,
        'DEADLINE_ELAPSED',
        now,
      );
      this._domainEvents.push({
        eventType: 'payment.expired',
        schemaVersion: 1,
        occurredAt: now,
        organizationId: this._organizationId,
        branchId: this._branchId,
        orderId: this._orderId,
        paymentId: this.id,
        aggregateType: 'Payment',
        aggregateId: this.id,
      });
    }

    const fromStatus = this._status;
    const reason =
      normalizeOptionalPaymentText(input.reason, 'reason', 500) ??
      'PAYMENT_REOPENED_FOR_NEW_ATTEMPT';

    this._deadline = nextDeadline;
    this.transitionStatus(
      PAYMENT_STATUS.PENDING,
      input.actorType,
      input.actorUserId ?? null,
      reason,
      now,
    );

    this._domainEvents.push({
      eventType: 'payment.reopened',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      fromStatus,
      reason,
      expiresAt: nextDeadline.expiresAt,
    });
  }

  startAttempt(input: {
    readonly attemptId?: UniqueId;
    readonly initiationId?: string | null;
    readonly merchantAccountId: string;
    readonly provider: GatewayProviderCode;
    readonly credentialSecretRef?: string | null;
    readonly credentialVersion?: number;
    readonly routingDecisionMode: RoutingDecisionMode;
    readonly callbackTokenHash: string;
    readonly now: Date;
  }): PaymentAttempt {
    const now = assertValidPaymentTimestamp(input.now, 'now');

    if (this.isSettled()) {
      throw new PaymentAlreadySettledError(this.id);
    }

    const blockingAttempt = this.findActiveOrUnknownAttempt();
    if (blockingAttempt) {
      throw new PaymentAttemptBlockedError(this.id, blockingAttempt.status);
    }

    if (this._status !== PAYMENT_STATUS.PENDING) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.PROCESSING,
      );
    }

    if (this._deadline.isExpired(now)) {
      throw new PaymentExpiredError(this.id);
    }

    const attemptNumber = this._attempts.length + 1;
    const attempt = PaymentAttempt.create({
      id: input.attemptId,
      paymentId: this.id,
      initiationId: input.initiationId ?? null,
      merchantAccountId: input.merchantAccountId,
      provider: input.provider,
      credentialSecretRef: input.credentialSecretRef ?? null,
      credentialVersion: input.credentialVersion ?? 1,
      attemptNumber,
      amount: this._payableAmount,
      routingDecisionMode: input.routingDecisionMode,
      callbackTokenHash: input.callbackTokenHash,
      now,
    });

    this._attempts.push(attempt);
    this.transitionStatus(
      PAYMENT_STATUS.PROCESSING,
      PAYMENT_ACTOR_TYPE.CUSTOMER,
      this._customerId,
      null,
      now,
    );

    this._domainEvents.push({
      eventType: 'payment.attempt_created',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      attemptId: attempt.id,
      attemptNumber: attempt.attemptNumber,
      provider: attempt.provider.value,
      merchantAccountId: attempt.merchantAccountId,
      amountInToman: attempt.amount.amountInToman,
    });

    return attempt;
  }

  markAttemptInitiationPending(attemptId: string, now: Date): void {
    const attempt = this.requireAttempt(attemptId);
    attempt.markInitiationPending(now);
    this._updatedAt = assertValidPaymentTimestamp(now, 'now');
  }

  markAttemptAwaitingCustomer(input: {
    readonly attemptId: string;
    readonly providerTransactionId?: string | null;
    readonly providerReference?: string | null;
    readonly redirectUrl: string;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    attempt.markAwaitingCustomer(input);
    this._updatedAt = assertValidPaymentTimestamp(input.now, 'now');
  }

  markAttemptVerifyPending(input: {
    readonly attemptId: string;
    readonly providerTransactionId?: string | null;
    readonly providerReference?: string | null;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    attempt.markVerifyPending(input);
    this._updatedAt = assertValidPaymentTimestamp(input.now, 'now');
  }

  recordAttemptSucceeded(input: {
    readonly attemptId: string;
    readonly evidence: VerifiedSettlementEvidence;
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
  }): {
    readonly becameSettled: boolean;
    readonly excessSettled: boolean;
    readonly lateSettlement: boolean;
  } {
    const attempt = this.requireAttempt(input.attemptId);
    const verifiedAt = assertValidPaymentTimestamp(
      input.evidence.verifiedAt,
      'verifiedAt',
    );

    if (this.isSettled()) {
      if (this._succeededAttemptId === attempt.id) {
        // Idempotent replay of the winning authoritative settlement verification.
        attempt.markSucceeded(input.evidence, attempt.lateSettlement);
        return {
          becameSettled: false,
          excessSettled: false,
          lateSettlement: this._lateSettlement,
        };
      }

      if (attempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED) {
        // Idempotent replay of an already recorded excess capture verification.
        attempt.markExcessSettled(input.evidence, attempt.lateSettlement);
        return {
          becameSettled: false,
          excessSettled: false,
          lateSettlement: attempt.lateSettlement,
        };
      }

      const attemptLate =
        attempt.status === PAYMENT_ATTEMPT_STATUS.EXPIRED ||
        attempt.status === PAYMENT_ATTEMPT_STATUS.FAILED ||
        attempt.status === PAYMENT_ATTEMPT_STATUS.CANCELLED ||
        this._deadline.isExpired(verifiedAt);

      attempt.markExcessSettled(input.evidence, attemptLate);
      this._updatedAt = verifiedAt;

      this._domainEvents.push({
        eventType: 'payment.excess_settled',
        schemaVersion: 1,
        occurredAt: verifiedAt,
        organizationId: this._organizationId,
        branchId: this._branchId,
        orderId: this._orderId,
        paymentId: this.id,
        aggregateType: 'Payment',
        aggregateId: this.id,
        attemptId: attempt.id,
        authoritativeSucceededAttemptId: this._succeededAttemptId!,
        provider: attempt.provider.value,
        merchantAccountId: attempt.merchantAccountId,
        providerTransactionId:
          input.evidence.transactionRef.providerTransactionId,
        amountInToman: attempt.amount.amountInToman,
        currency: attempt.currency,
        lateSettlement: attemptLate,
      });

      return {
        becameSettled: false,
        excessSettled: true,
        lateSettlement: attemptLate,
      };
    }

    const isClosedPaymentStatus =
      this._status === PAYMENT_STATUS.EXPIRED ||
      this._status === PAYMENT_STATUS.CANCELLED ||
      this._status === PAYMENT_STATUS.FAILED;
    const isSettleableUnsettledStatus =
      isClosedPaymentStatus ||
      this._status === PAYMENT_STATUS.PENDING ||
      this._status === PAYMENT_STATUS.PROCESSING ||
      this._status === PAYMENT_STATUS.REQUIRES_RECONCILIATION;

    if (!isSettleableUnsettledStatus) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.SUCCEEDED,
      );
    }

    const lateSettlement =
      isClosedPaymentStatus ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.EXPIRED ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.FAILED ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.CANCELLED ||
      this._deadline.isExpired(verifiedAt);

    attempt.markSucceeded(input.evidence, lateSettlement);

    // Only cancel a sibling attempt that was never transmitted externally;
    // any in-flight/unknown sibling retains its state so concurrent capture -> EXCESS_SETTLED.
    for (const sibling of this._attempts) {
      if (
        sibling.id !== attempt.id &&
        sibling.status === PAYMENT_ATTEMPT_STATUS.CREATED
      ) {
        sibling.cancel('SUPERSEDED_BY_VERIFIED_SETTLEMENT', verifiedAt);
      }
    }

    this._succeededAt = verifiedAt;
    this._succeededAttemptId = attempt.id;
    this._lateSettlement = lateSettlement;

    this.transitionStatus(
      PAYMENT_STATUS.SUCCEEDED,
      input.actorType,
      input.actorUserId ?? null,
      lateSettlement ? 'LATE_VERIFIED_SETTLEMENT' : null,
      verifiedAt,
    );

    this._domainEvents.push({
      eventType: 'payment.succeeded',
      schemaVersion: 1,
      occurredAt: verifiedAt,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      attemptId: attempt.id,
      provider: attempt.provider.value,
      merchantAccountId: attempt.merchantAccountId,
      providerTransactionId:
        input.evidence.transactionRef.providerTransactionId,
      amountInToman: this._payableAmount.amountInToman,
      currency: this._payableAmount.currency,
      lateSettlement,
    });

    return { becameSettled: true, excessSettled: false, lateSettlement };
  }

  recordAttemptFailed(input: {
    readonly attemptId: string;
    readonly failureCode?: string | null;
    readonly failureMessage?: string | null;
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    const now = assertValidPaymentTimestamp(input.now, 'now');

    attempt.markFailed({
      failureCode: input.failureCode,
      failureMessage: input.failureMessage,
      now,
    });

    this._domainEvents.push({
      eventType: 'payment.attempt_failed',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      attemptId: attempt.id,
      provider: attempt.provider.value,
      merchantAccountId: attempt.merchantAccountId,
      failureCode: attempt.failureCode,
    });

    if (this.isSettled()) {
      // A prior winning Attempt already settled this Payment; losing siblings must not downgrade it.
      this._updatedAt = now;
      return;
    }

    if (this._deadline.isExpired(now)) {
      this.transitionStatus(
        PAYMENT_STATUS.EXPIRED,
        PAYMENT_ACTOR_TYPE.SYSTEM,
        null,
        'ATTEMPT_FAILED_AFTER_DEADLINE',
        now,
      );
      this._domainEvents.push({
        eventType: 'payment.expired',
        schemaVersion: 1,
        occurredAt: now,
        organizationId: this._organizationId,
        branchId: this._branchId,
        orderId: this._orderId,
        paymentId: this.id,
        aggregateType: 'Payment',
        aggregateId: this.id,
      });
    } else {
      this.transitionStatus(
        PAYMENT_STATUS.PENDING,
        input.actorType,
        input.actorUserId ?? null,
        attempt.failureCode,
        now,
      );
    }
  }

  recordAttemptUnknown(input: {
    readonly attemptId: string;
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly nextReconcileAt: Date;
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    const now = assertValidPaymentTimestamp(input.now, 'now');

    if (attempt.isManualReviewRequired()) {
      attempt.escalateToManualReview({
        reasonCode: input.reasonCode,
        reasonMessage: input.reasonMessage,
        now,
      });
      this._updatedAt = now;
      return;
    }

    const wasAlreadyUnknown = attempt.isUnknown();

    if (wasAlreadyUnknown) {
      attempt.recordStillUnknown({
        reasonCode: input.reasonCode,
        reasonMessage: input.reasonMessage,
        nextReconcileAt: input.nextReconcileAt,
        now,
      });
      this._updatedAt = now;
      return;
    }

    attempt.markUnknown({
      reasonCode: input.reasonCode,
      reasonMessage: input.reasonMessage,
      nextReconcileAt: input.nextReconcileAt,
      now,
    });

    if (this.isSettled()) {
      // Keep settled Payment status intact while the sibling Attempt stays UNKNOWN for excess-capture inquiry.
      this._updatedAt = now;
      return;
    }

    this.transitionStatus(
      PAYMENT_STATUS.REQUIRES_RECONCILIATION,
      input.actorType,
      input.actorUserId ?? null,
      attempt.failureCode,
      now,
    );

    this._domainEvents.push({
      eventType: 'payment.requires_reconciliation',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      attemptId: attempt.id,
      provider: attempt.provider.value,
      merchantAccountId: attempt.merchantAccountId,
      reasonCode: attempt.failureCode,
    });
  }

  /**
   * Explicitly escalates an exhausted UNKNOWN attempt to MANUAL_REVIEW_REQUIRED
   * while preserving audit history and without falsely treating unresolved state as FAILED.
   */
  escalateAttemptToManualReview(input: {
    readonly attemptId: string;
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const wasManualReview = attempt.isManualReviewRequired();

    attempt.escalateToManualReview({
      reasonCode: input.reasonCode,
      reasonMessage: input.reasonMessage,
      now,
    });

    if (wasManualReview) {
      this._updatedAt = now;
      return;
    }

    if (this.isSettled()) {
      this._updatedAt = now;
    } else if (this._status !== PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
      this.transitionStatus(
        PAYMENT_STATUS.REQUIRES_RECONCILIATION,
        input.actorType,
        input.actorUserId ?? null,
        `MANUAL_REVIEW_ESCALATED:${attempt.escalationReason ?? 'MAX_RETRIES'}`,
        now,
      );
    } else {
      this._updatedAt = now;
      this._statusHistory.push(
        PaymentStatusHistoryEntry.create({
          fromStatus: this._status,
          toStatus: this._status,
          changedByActorType: input.actorType,
          changedByUserId: input.actorUserId ?? null,
          reason:
            `MANUAL_REVIEW_ESCALATED:${attempt.escalationReason ?? 'MAX_RETRIES'}`.slice(
              0,
              500,
            ),
          occurredAt: now,
        }),
      );
    }

    this._domainEvents.push({
      eventType: 'payment.attempt_manual_review_required',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      attemptId: attempt.id,
      provider: attempt.provider.value,
      merchantAccountId: attempt.merchantAccountId,
      reconcileAttempts: attempt.reconcileAttempts,
      escalationReason: attempt.escalationReason,
    });
  }

  recordAttemptExpiredAfterInquiry(input: {
    readonly attemptId: string;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (!this._deadline.isExpired(now)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.DEADLINE_INVALID,
        'Cannot expire attempt before payment deadline.',
      );
    }

    attempt.expire(now);

    if (this.isSettled()) {
      this._updatedAt = now;
      return;
    }

    this.transitionStatus(
      PAYMENT_STATUS.EXPIRED,
      PAYMENT_ACTOR_TYPE.SYSTEM,
      null,
      'INQUIRY_CONFIRMED_UNPAID_EXPIRED',
      now,
    );
    this._domainEvents.push({
      eventType: 'payment.expired',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
    });
  }

  expire(nowInput: Date): void {
    const now = assertValidPaymentTimestamp(nowInput, 'now');
    if (!this._deadline.isExpired(now)) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.EXPIRED,
        'Payment deadline has not been reached yet.',
      );
    }

    if (this._status === PAYMENT_STATUS.EXPIRED) {
      return;
    }

    if (this._status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.EXPIRED,
        'Cannot expire a Payment with an UNKNOWN attempt outcome before reconciliation.',
      );
    }

    const activeAttempt = this.findActiveOrUnknownAttempt();
    if (activeAttempt) {
      if (activeAttempt.status === PAYMENT_ATTEMPT_STATUS.CREATED) {
        activeAttempt.expire(now);
      } else {
        throw new PaymentStateTransitionNotAllowedError(
          this._status,
          PAYMENT_STATUS.EXPIRED,
          `Cannot expire Payment while attempt is in "${activeAttempt.status}" state; reconcile first.`,
        );
      }
    }

    if (
      this._status !== PAYMENT_STATUS.PENDING &&
      this._status !== PAYMENT_STATUS.PROCESSING
    ) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.EXPIRED,
      );
    }

    this.transitionStatus(
      PAYMENT_STATUS.EXPIRED,
      PAYMENT_ACTOR_TYPE.SYSTEM,
      null,
      'DEADLINE_ELAPSED',
      now,
    );
    this._domainEvents.push({
      eventType: 'payment.expired',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
    });
  }

  cancel(input: {
    readonly actorType: PaymentActorType;
    readonly actorUserId: string | null;
    readonly reason?: string | null;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (this.isSettled()) {
      throw new PaymentAlreadySettledError(this.id);
    }
    if (this._status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.CANCELLED,
        'Cannot cancel Payment while an attempt outcome is UNKNOWN.',
      );
    }

    const activeAttempt = this.findActiveOrUnknownAttempt();
    if (activeAttempt) {
      if (activeAttempt.status !== PAYMENT_ATTEMPT_STATUS.CREATED) {
        throw new PaymentAttemptBlockedError(this.id, activeAttempt.status);
      }
      activeAttempt.cancel(input.reason ?? null, now);
    }

    if (
      this._status !== PAYMENT_STATUS.PENDING &&
      this._status !== PAYMENT_STATUS.PROCESSING
    ) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.CANCELLED,
      );
    }

    const reason = normalizeOptionalPaymentText(input.reason, 'reason', 500);
    this.transitionStatus(
      PAYMENT_STATUS.CANCELLED,
      input.actorType,
      input.actorUserId,
      reason,
      now,
    );
    this._domainEvents.push({
      eventType: 'payment.cancelled',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      actorType: input.actorType,
      actorUserId: input.actorUserId,
      reason,
    });
  }

  markTerminallyFailed(input: {
    readonly reason?: string | null;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (this._status !== PAYMENT_STATUS.PENDING) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.FAILED,
      );
    }
    if (this.findActiveOrUnknownAttempt()) {
      throw new PaymentAttemptBlockedError(
        this.id,
        this.findActiveOrUnknownAttempt()!.status,
      );
    }

    const reason = normalizeOptionalPaymentText(input.reason, 'reason', 500);
    this.transitionStatus(
      PAYMENT_STATUS.FAILED,
      PAYMENT_ACTOR_TYPE.SYSTEM,
      null,
      reason,
      now,
    );
    this._domainEvents.push({
      eventType: 'payment.failed',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this.id,
      aggregateType: 'Payment',
      aggregateId: this.id,
      reason,
    });
  }

  applyRefundCompleted(input: {
    readonly refundedDelta: PaymentMoney;
    readonly actorType: PaymentActorType;
    readonly actorUserId: string | null;
    readonly now: Date;
  }): void {
    if (!this.isSettled()) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_STATUS.PARTIALLY_REFUNDED,
        'Cannot apply refund to an unsettled Payment.',
      );
    }
    if (!input.refundedDelta.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Refund delta must be positive.',
      );
    }

    const nextTotal = this._refundedAmount.add(
      input.refundedDelta,
      'refundedAmount',
    );
    if (nextTotal.isGreaterThan(this._payableAmount)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_EXCEEDS_REFUNDABLE_AMOUNT,
        'Total refunded amount cannot exceed settled payable amount.',
      );
    }

    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._refundedAmount = nextTotal;
    const nextStatus = nextTotal.equals(this._payableAmount)
      ? PAYMENT_STATUS.REFUNDED
      : PAYMENT_STATUS.PARTIALLY_REFUNDED;

    this.transitionStatus(
      nextStatus,
      input.actorType,
      input.actorUserId,
      'REFUND_SUCCEEDED',
      now,
    );
  }

  /**
   * Bucket 2 accounting: updates the specific EXCESS_SETTLED attempt's refund
   * total without touching Payment.refundedAmount, Payment.status, or Order.paymentStatus.
   */
  applyExcessRefundCompleted(input: {
    readonly attemptId: string;
    readonly refundedDelta: PaymentMoney;
    readonly now: Date;
  }): void {
    const attempt = this.requireAttempt(input.attemptId);
    attempt.applyExcessRefundCompleted({
      refundedDelta: input.refundedDelta,
      now: input.now,
    });
    this._updatedAt = assertValidPaymentTimestamp(input.now, 'now');
  }

  getExcessSettledAttempts(): readonly PaymentAttempt[] {
    return Object.freeze(
      this._attempts.filter(
        (attempt) => attempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED,
      ),
    );
  }

  isSettled(): boolean {
    return (
      this._status === PAYMENT_STATUS.SUCCEEDED ||
      this._status === PAYMENT_STATUS.PARTIALLY_REFUNDED ||
      this._status === PAYMENT_STATUS.REFUNDED
    );
  }

  getRemainingRefundableAmount(): PaymentMoney {
    if (!this.isSettled()) {
      return PaymentMoney.zero(this._payableAmount.currency);
    }
    return this._payableAmount.subtract(this._refundedAmount);
  }

  getSucceededAttempt(): PaymentAttempt | null {
    if (!this._succeededAttemptId) {
      return null;
    }
    return (
      this._attempts.find(
        (attempt) => attempt.id === this._succeededAttemptId,
      ) ?? null
    );
  }

  findActiveOrUnknownAttempt(): PaymentAttempt | null {
    return (
      this._attempts.find((attempt) => attempt.isActiveOrUnknown()) ?? null
    );
  }

  findLatestAttempt(): PaymentAttempt | null {
    return this._attempts.length > 0
      ? this._attempts[this._attempts.length - 1]!
      : null;
  }

  requireAttempt(attemptId: string): PaymentAttempt {
    const found = this._attempts.find((attempt) => attempt.id === attemptId);
    if (!found) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ATTEMPT_NOT_FOUND,
        `Attempt "${attemptId}" was not found on Payment "${this.id}".`,
      );
    }
    return found;
  }

  pullDomainEvents(): readonly PaymentDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents.length = 0;
    return Object.freeze(events);
  }

  private transitionStatus(
    toStatus: PaymentStatus,
    actorType: PaymentActorType,
    actorUserId: string | null,
    reason: string | null,
    now: Date,
  ): void {
    const fromStatus = this._status;
    this._status = toStatus;
    this._updatedAt = now;
    if (fromStatus !== toStatus) {
      this._statusHistory.push(
        PaymentStatusHistoryEntry.create({
          fromStatus,
          toStatus,
          changedByActorType: actorType,
          changedByUserId: actorUserId,
          reason,
          occurredAt: now,
        }),
      );
    }
  }

  get id(): string {
    return this.getId().getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get branchId(): string {
    return this._branchId;
  }

  get orderId(): string {
    return this._orderId;
  }

  get customerId(): string {
    return this._customerId;
  }

  get pricingQuoteId(): string {
    return this._pricingQuoteId;
  }

  get orderPayableAmount(): PaymentMoney {
    return this._orderPayableAmount;
  }

  get gatewayFeeAmount(): PaymentMoney {
    return this._gatewayFeeAmount;
  }

  get payableAmount(): PaymentMoney {
    return this._payableAmount;
  }

  get refundedAmount(): PaymentMoney {
    return this._refundedAmount;
  }

  get currency(): PaymentCurrency {
    return this._payableAmount.currency;
  }

  get status(): PaymentStatus {
    return this._status;
  }

  get idempotencyKey(): IdempotencyKey | null {
    return this._idempotencyKey;
  }

  get requestFingerprint(): string | null {
    return this._requestFingerprint;
  }

  get expiresAt(): Date {
    return this._deadline.expiresAt;
  }

  get deadline(): PaymentDeadline {
    return this._deadline;
  }

  get succeededAt(): Date | null {
    return this._succeededAt ? new Date(this._succeededAt.getTime()) : null;
  }

  get succeededAttemptId(): string | null {
    return this._succeededAttemptId;
  }

  get lateSettlement(): boolean {
    return this._lateSettlement;
  }

  get attempts(): readonly PaymentAttempt[] {
    return Object.freeze([...this._attempts]);
  }

  get statusHistory(): readonly PaymentStatusHistoryEntry[] {
    return Object.freeze([...this._statusHistory]);
  }

  get createdAt(): Date {
    return new Date(this._createdAt.getTime());
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt.getTime());
  }

  get version(): number {
    return this._version;
  }
}
