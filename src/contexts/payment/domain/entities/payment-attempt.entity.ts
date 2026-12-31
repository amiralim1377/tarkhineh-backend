import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  InvalidPaymentDataError,
  PaymentSettlementMismatchError,
  PaymentStateTransitionNotAllowedError,
} from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import {
  ACTIVE_OR_UNKNOWN_ATTEMPT_STATUSES,
  PAYMENT_ATTEMPT_STATUS,
  type PaymentAttemptStatus,
  type PaymentCurrency,
  type RoutingDecisionMode,
} from '../types/payment.types.js';
import { GatewayProviderCode } from '../value-objects/gateway-provider-code.vo.js';
import { PaymentMoney } from '../value-objects/payment-money.vo.js';
import {
  assertPositiveVersion,
  assertValidPaymentTimestamp,
  normalizeRequiredPaymentText,
  sanitizeProviderText,
} from '../value-objects/payment-validation.helper.js';
import { ProviderTransactionRef } from '../value-objects/provider-transaction-ref.vo.js';

export interface CreatePaymentAttemptInput {
  readonly id?: UniqueId;
  readonly paymentId: string;
  readonly initiationId?: string | null;
  readonly merchantAccountId: string;
  readonly provider: GatewayProviderCode;
  readonly credentialSecretRef?: string | null;
  readonly credentialVersion?: number;
  readonly attemptNumber: number;
  readonly amount: PaymentMoney;
  readonly routingDecisionMode: RoutingDecisionMode;
  readonly callbackTokenHash: string;
  readonly now: Date;
}

export interface ReconstitutePaymentAttemptInput {
  readonly id: UniqueId;
  readonly paymentId: string;
  readonly initiationId?: string | null;
  readonly merchantAccountId: string;
  readonly provider: GatewayProviderCode;
  readonly credentialSecretRef?: string | null;
  readonly credentialVersion?: number;
  readonly attemptNumber: number;
  readonly status: PaymentAttemptStatus;
  readonly amount: PaymentMoney;
  readonly refundedAmount?: PaymentMoney;
  readonly routingDecisionMode: RoutingDecisionMode;
  readonly callbackTokenHash: string;
  readonly providerTransactionId: string | null;
  readonly providerReference: string | null;
  readonly redirectUrl: string | null;
  readonly initiationStartedAt: Date | null;
  readonly initiatedAt: Date | null;
  readonly verifiedAt: Date | null;
  readonly completedAt: Date | null;
  readonly lastUnknownAt: Date | null;
  readonly nextReconcileAt: Date | null;
  readonly reconcileAttempts: number;
  readonly manualReviewRequiredAt?: Date | null;
  readonly escalationReason?: string | null;
  readonly failureCode: string | null;
  readonly failureMessage: string | null;
  readonly lateSettlement: boolean;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface VerifiedSettlementEvidence {
  readonly provider: GatewayProviderCode;
  readonly merchantAccountId: string;
  readonly amount: PaymentMoney;
  readonly transactionRef: ProviderTransactionRef;
  readonly verifiedAt: Date;
}

export class PaymentAttempt extends Entity<UniqueId> {
  private readonly _paymentId: string;
  private readonly _initiationId: string | null;
  private readonly _merchantAccountId: string;
  private readonly _provider: GatewayProviderCode;
  private readonly _credentialSecretRef: string | null;
  private readonly _credentialVersion: number;
  private readonly _attemptNumber: number;
  private _status: PaymentAttemptStatus;
  private readonly _amount: PaymentMoney;
  private _refundedAmount: PaymentMoney;
  private readonly _routingDecisionMode: RoutingDecisionMode;
  private readonly _callbackTokenHash: string;
  private _providerTransactionId: string | null;
  private _providerReference: string | null;
  private _redirectUrl: string | null;
  private _initiationStartedAt: Date | null;
  private _initiatedAt: Date | null;
  private _verifiedAt: Date | null;
  private _completedAt: Date | null;
  private _lastUnknownAt: Date | null;
  private _nextReconcileAt: Date | null;
  private _reconcileAttempts: number;
  private _manualReviewRequiredAt: Date | null;
  private _escalationReason: string | null;
  private _failureCode: string | null;
  private _failureMessage: string | null;
  private _lateSettlement: boolean;
  private _version: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: ReconstitutePaymentAttemptInput) {
    super(props.id);
    this._paymentId = props.paymentId;
    this._initiationId = props.initiationId ?? null;
    this._merchantAccountId = props.merchantAccountId;
    this._provider = props.provider;
    this._credentialSecretRef = props.credentialSecretRef ?? null;
    this._credentialVersion = props.credentialVersion ?? 1;
    this._attemptNumber = props.attemptNumber;
    this._status = props.status;
    this._amount = props.amount;
    this._refundedAmount =
      props.refundedAmount ?? PaymentMoney.zero(props.amount.currency);
    this._routingDecisionMode = props.routingDecisionMode;
    this._callbackTokenHash = props.callbackTokenHash;
    this._providerTransactionId = props.providerTransactionId;
    this._providerReference = props.providerReference;
    this._redirectUrl = props.redirectUrl;
    this._initiationStartedAt = props.initiationStartedAt;
    this._initiatedAt = props.initiatedAt;
    this._verifiedAt = props.verifiedAt;
    this._completedAt = props.completedAt;
    this._lastUnknownAt = props.lastUnknownAt;
    this._nextReconcileAt = props.nextReconcileAt;
    this._reconcileAttempts = props.reconcileAttempts;
    this._manualReviewRequiredAt = props.manualReviewRequiredAt ?? null;
    this._escalationReason = props.escalationReason ?? null;
    this._failureCode = props.failureCode;
    this._failureMessage = props.failureMessage;
    this._lateSettlement = props.lateSettlement;
    this._version = props.version;
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  static create(input: CreatePaymentAttemptInput): PaymentAttempt {
    const id = input.id ?? new UniqueId();
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (!input.amount.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'PaymentAttempt amount must be positive.',
      );
    }
    if (!Number.isSafeInteger(input.attemptNumber) || input.attemptNumber < 1) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.INVALID_DATA,
        'attemptNumber must be a positive safe integer.',
      );
    }

    return new PaymentAttempt({
      id,
      paymentId: normalizeRequiredPaymentText(
        input.paymentId,
        'paymentId',
        128,
      ),
      initiationId: input.initiationId?.trim() || null,
      merchantAccountId: normalizeRequiredPaymentText(
        input.merchantAccountId,
        'merchantAccountId',
        128,
      ),
      provider: input.provider,
      credentialSecretRef: input.credentialSecretRef?.trim() || null,
      credentialVersion: input.credentialVersion ?? 1,
      attemptNumber: input.attemptNumber,
      status: PAYMENT_ATTEMPT_STATUS.CREATED,
      amount: input.amount,
      refundedAmount: PaymentMoney.zero(input.amount.currency),
      routingDecisionMode: input.routingDecisionMode,
      callbackTokenHash: normalizeRequiredPaymentText(
        input.callbackTokenHash,
        'callbackTokenHash',
        128,
      ),
      providerTransactionId: null,
      providerReference: null,
      redirectUrl: null,
      initiationStartedAt: null,
      initiatedAt: null,
      verifiedAt: null,
      completedAt: null,
      lastUnknownAt: null,
      nextReconcileAt: null,
      reconcileAttempts: 0,
      manualReviewRequiredAt: null,
      escalationReason: null,
      failureCode: null,
      failureMessage: null,
      lateSettlement: false,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(input: ReconstitutePaymentAttemptInput): PaymentAttempt {
    assertPositiveVersion(input.version);
    if (!input.amount.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Persisted PaymentAttempt amount must be positive.',
      );
    }
    if (!Object.values(PAYMENT_ATTEMPT_STATUS).includes(input.status)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.INVALID_DATA,
        `Invalid PaymentAttempt status "${String(input.status)}".`,
      );
    }
    const refundedAmount =
      input.refundedAmount ?? PaymentMoney.zero(input.amount.currency);
    if (refundedAmount.isGreaterThan(input.amount)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_EXCEEDS_REFUNDABLE_AMOUNT,
        'Persisted PaymentAttempt refundedAmount cannot exceed attempt amount.',
      );
    }
    if (
      refundedAmount.isPositive() &&
      input.status !== PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.INVALID_DATA,
        'Only EXCESS_SETTLED PaymentAttempts can carry attempt-level refundedAmount.',
      );
    }

    return new PaymentAttempt({
      ...input,
      initiationId: input.initiationId?.trim() || null,
      refundedAmount,
    });
  }

  isActiveOrUnknown(): boolean {
    return ACTIVE_OR_UNKNOWN_ATTEMPT_STATUSES.has(this._status);
  }

  isUnknown(): boolean {
    return this._status === PAYMENT_ATTEMPT_STATUS.UNKNOWN;
  }

  isManualReviewRequired(): boolean {
    return this._status === PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED;
  }

  markInitiationPending(nowInput: Date): void {
    if (this._status !== PAYMENT_ATTEMPT_STATUS.CREATED) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
        `PaymentAttempt cannot transition from "${this._status}" to "INITIATION_PENDING".`,
      );
    }
    const now = assertValidPaymentTimestamp(nowInput, 'now');
    this._status = PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING;
    this._initiationStartedAt = now;
    this._updatedAt = now;
  }

  markAwaitingCustomer(input: {
    readonly providerTransactionId?: string | null;
    readonly providerReference?: string | null;
    readonly redirectUrl: string;
    readonly now: Date;
  }): void {
    if (this._status !== PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
        `PaymentAttempt cannot transition from "${this._status}" to "AWAITING_CUSTOMER".`,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const redirectUrl = normalizeRequiredPaymentText(
      input.redirectUrl,
      'redirectUrl',
      2048,
    );
    this._status = PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER;
    this._providerTransactionId = sanitizeProviderText(
      input.providerTransactionId,
      191,
    );
    this._providerReference = sanitizeProviderText(
      input.providerReference,
      191,
    );
    this._redirectUrl = redirectUrl;
    this._initiatedAt = now;
    this._updatedAt = now;
  }

  markVerifyPending(input: {
    readonly providerTransactionId?: string | null;
    readonly providerReference?: string | null;
    readonly now: Date;
  }): void {
    if (
      this._status !== PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER &&
      this._status !== PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING &&
      this._status !== PAYMENT_ATTEMPT_STATUS.UNKNOWN &&
      this._status !== PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED
    ) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
        `PaymentAttempt cannot transition from "${this._status}" to "VERIFY_PENDING".`,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (input.providerTransactionId && !this._providerTransactionId) {
      this._providerTransactionId = sanitizeProviderText(
        input.providerTransactionId,
        191,
      );
    }
    if (input.providerReference && !this._providerReference) {
      this._providerReference = sanitizeProviderText(
        input.providerReference,
        191,
      );
    }
    if (this._status === PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER) {
      this._status = PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING;
    }
    this._updatedAt = now;
  }

  markSucceeded(evidence: VerifiedSettlementEvidence, late = false): void {
    if (this._status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED) {
      if (
        this._providerTransactionId ===
        evidence.transactionRef.providerTransactionId
      ) {
        return;
      }
      throw new PaymentSettlementMismatchError(
        `Attempt "${this.id}" is already settled with a different provider transaction ID.`,
      );
    }

    const allowedStatuses: ReadonlySet<PaymentAttemptStatus> = late
      ? new Set([
          PAYMENT_ATTEMPT_STATUS.EXPIRED,
          PAYMENT_ATTEMPT_STATUS.FAILED,
          PAYMENT_ATTEMPT_STATUS.CANCELLED,
          PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
          PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
          PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
          PAYMENT_ATTEMPT_STATUS.UNKNOWN,
          PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
        ])
      : new Set([
          PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
          PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
          PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
          PAYMENT_ATTEMPT_STATUS.UNKNOWN,
          PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
        ]);

    if (!allowedStatuses.has(this._status)) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.SUCCEEDED,
        `PaymentAttempt cannot transition from "${this._status}" to "SUCCEEDED".`,
      );
    }

    this.assertEvidenceMatches(evidence);

    const verifiedAt = assertValidPaymentTimestamp(
      evidence.verifiedAt,
      'verifiedAt',
    );
    this._status = PAYMENT_ATTEMPT_STATUS.SUCCEEDED;
    this._providerTransactionId = evidence.transactionRef.providerTransactionId;
    if (evidence.transactionRef.providerReference !== null) {
      this._providerReference = evidence.transactionRef.providerReference;
    }
    this._verifiedAt = verifiedAt;
    this._completedAt = verifiedAt;
    this._nextReconcileAt = null;
    this._failureCode = null;
    this._failureMessage = null;
    this._lateSettlement = late;
    this._updatedAt = verifiedAt;
  }

  markExcessSettled(evidence: VerifiedSettlementEvidence, late = false): void {
    if (this._status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED) {
      if (
        this._providerTransactionId ===
        evidence.transactionRef.providerTransactionId
      ) {
        return;
      }
      throw new PaymentSettlementMismatchError(
        `Excess attempt "${this.id}" is already settled with a different provider transaction ID.`,
      );
    }
    if (this._status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED) {
      throw new PaymentSettlementMismatchError(
        `Attempt "${this.id}" is already the authoritative SUCCEEDED attempt.`,
      );
    }

    const allowedStatuses: ReadonlySet<PaymentAttemptStatus> = late
      ? new Set([
          PAYMENT_ATTEMPT_STATUS.EXPIRED,
          PAYMENT_ATTEMPT_STATUS.FAILED,
          PAYMENT_ATTEMPT_STATUS.CANCELLED,
          PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
          PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
          PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
          PAYMENT_ATTEMPT_STATUS.UNKNOWN,
          PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
        ])
      : new Set([
          PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
          PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
          PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
          PAYMENT_ATTEMPT_STATUS.UNKNOWN,
          PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
          PAYMENT_ATTEMPT_STATUS.EXPIRED,
          PAYMENT_ATTEMPT_STATUS.FAILED,
          PAYMENT_ATTEMPT_STATUS.CANCELLED,
        ]);

    if (!allowedStatuses.has(this._status)) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED,
        `PaymentAttempt cannot transition from "${this._status}" to "EXCESS_SETTLED".`,
      );
    }

    this.assertEvidenceMatches(evidence);

    const verifiedAt = assertValidPaymentTimestamp(
      evidence.verifiedAt,
      'verifiedAt',
    );
    this._status = PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED;
    this._providerTransactionId = evidence.transactionRef.providerTransactionId;
    if (evidence.transactionRef.providerReference !== null) {
      this._providerReference = evidence.transactionRef.providerReference;
    }
    this._verifiedAt = verifiedAt;
    this._completedAt = verifiedAt;
    this._nextReconcileAt = null;
    this._failureCode = null;
    this._failureMessage = null;
    this._lateSettlement = late;
    this._updatedAt = verifiedAt;
  }

  applyExcessRefundCompleted(input: {
    readonly refundedDelta: PaymentMoney;
    readonly now: Date;
  }): void {
    if (this._status !== PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED,
        'Attempt-level excess refunds apply only to EXCESS_SETTLED attempts.',
      );
    }
    if (!input.refundedDelta.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Excess refund delta must be positive.',
      );
    }
    const nextTotal = this._refundedAmount.add(
      input.refundedDelta,
      'attempt.refundedAmount',
    );
    if (nextTotal.isGreaterThan(this._amount)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_EXCEEDS_REFUNDABLE_AMOUNT,
        'Excess refunded amount cannot exceed excess attempt captured amount.',
      );
    }
    this._refundedAmount = nextTotal;
    this._updatedAt = assertValidPaymentTimestamp(input.now, 'now');
  }

  getRemainingExcessRefundableAmount(): PaymentMoney {
    if (this._status !== PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED) {
      return PaymentMoney.zero(this._amount.currency);
    }
    return this._amount.subtract(this._refundedAmount);
  }

  markFailed(input: {
    readonly failureCode?: string | null;
    readonly failureMessage?: string | null;
    readonly now: Date;
  }): void {
    const allowed: ReadonlySet<PaymentAttemptStatus> = new Set([
      PAYMENT_ATTEMPT_STATUS.CREATED,
      PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
      PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
      PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
      PAYMENT_ATTEMPT_STATUS.UNKNOWN,
      PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
    ]);
    if (!allowed.has(this._status)) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.FAILED,
        `PaymentAttempt cannot transition from "${this._status}" to "FAILED".`,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._status = PAYMENT_ATTEMPT_STATUS.FAILED;
    this._failureCode = sanitizeProviderText(input.failureCode, 100);
    this._failureMessage = sanitizeProviderText(input.failureMessage, 500);
    this._nextReconcileAt = null;
    this._completedAt = now;
    this._updatedAt = now;
  }

  markUnknown(input: {
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly nextReconcileAt: Date;
    readonly now: Date;
  }): void {
    const allowed: ReadonlySet<PaymentAttemptStatus> = new Set([
      PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
      PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
      PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
      PAYMENT_ATTEMPT_STATUS.UNKNOWN,
    ]);
    if (!allowed.has(this._status)) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.UNKNOWN,
        `PaymentAttempt cannot transition from "${this._status}" to "UNKNOWN".`,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const nextReconcileAt = assertValidPaymentTimestamp(
      input.nextReconcileAt,
      'nextReconcileAt',
    );
    this._status = PAYMENT_ATTEMPT_STATUS.UNKNOWN;
    this._failureCode = sanitizeProviderText(input.reasonCode, 100);
    this._failureMessage = sanitizeProviderText(input.reasonMessage, 500);
    this._lastUnknownAt = now;
    this._nextReconcileAt = nextReconcileAt;
    this._updatedAt = now;
  }

  recordStillUnknown(input: {
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly nextReconcileAt: Date;
    readonly now: Date;
  }): void {
    if (this._status !== PAYMENT_ATTEMPT_STATUS.UNKNOWN) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.UNKNOWN,
        'Only an UNKNOWN attempt can record a still-unknown reconciliation outcome.',
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._reconcileAttempts += 1;
    this._failureCode =
      sanitizeProviderText(input.reasonCode, 100) ?? this._failureCode;
    this._failureMessage =
      sanitizeProviderText(input.reasonMessage, 500) ?? this._failureMessage;
    this._lastUnknownAt = now;
    this._nextReconcileAt = assertValidPaymentTimestamp(
      input.nextReconcileAt,
      'nextReconcileAt',
    );
    this._updatedAt = now;
  }

  /**
   * Moves an unresolved UNKNOWN attempt out of automated backoff polling into
   * explicit MANUAL_REVIEW_REQUIRED after bounded retries exhaust, preserving
   * failure provenance without treating unresolved uncertainty as FAILED.
   */
  escalateToManualReview(input: {
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (this._status === PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED) {
      this._reconcileAttempts += 1;
      this._lastUnknownAt = now;
      this._failureCode =
        sanitizeProviderText(input.reasonCode, 100) ?? this._failureCode;
      this._failureMessage =
        sanitizeProviderText(input.reasonMessage, 500) ?? this._failureMessage;
      this._updatedAt = now;
      return;
    }
    if (this._status !== PAYMENT_ATTEMPT_STATUS.UNKNOWN) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
        `Only an UNKNOWN attempt can escalate to MANUAL_REVIEW_REQUIRED (current "${this._status}").`,
      );
    }
    this._reconcileAttempts += 1;
    this._status = PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED;
    this._lastUnknownAt = now;
    this._nextReconcileAt = null;
    this._manualReviewRequiredAt = this._manualReviewRequiredAt ?? now;
    this._escalationReason =
      sanitizeProviderText(
        input.reasonCode ?? input.reasonMessage,
        191,
      ) ?? 'RECONCILIATION_RETRY_LIMIT_EXHAUSTED';
    this._failureCode =
      sanitizeProviderText(input.reasonCode, 100) ?? this._failureCode;
    this._failureMessage =
      sanitizeProviderText(input.reasonMessage, 500) ?? this._failureMessage;
    this._updatedAt = now;
  }

  cancel(reason: string | null, nowInput: Date): void {
    if (this._status !== PAYMENT_ATTEMPT_STATUS.CREATED) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.CANCELLED,
        'Only a CREATED attempt that has not been transmitted can be cancelled.',
      );
    }
    const now = assertValidPaymentTimestamp(nowInput, 'now');
    this._status = PAYMENT_ATTEMPT_STATUS.CANCELLED;
    this._failureCode = 'CANCELLED_BEFORE_TRANSMISSION';
    this._failureMessage = sanitizeProviderText(reason, 500);
    this._completedAt = now;
    this._updatedAt = now;
  }

  expire(nowInput: Date): void {
    if (
      this._status !== PAYMENT_ATTEMPT_STATUS.CREATED &&
      this._status !== PAYMENT_ATTEMPT_STATUS.UNKNOWN &&
      this._status !== PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED
    ) {
      throw new PaymentStateTransitionNotAllowedError(
        this._status,
        PAYMENT_ATTEMPT_STATUS.EXPIRED,
        'Only a CREATED or provider-confirmed-unpaid UNKNOWN attempt can be expired.',
      );
    }
    const now = assertValidPaymentTimestamp(nowInput, 'now');
    this._status = PAYMENT_ATTEMPT_STATUS.EXPIRED;
    this._nextReconcileAt = null;
    this._completedAt = now;
    this._updatedAt = now;
  }

  private assertEvidenceMatches(evidence: VerifiedSettlementEvidence): void {
    if (!this._provider.equals(evidence.provider)) {
      throw new PaymentSettlementMismatchError(
        `Provider mismatch: expected "${this._provider.value}", received "${evidence.provider.value}".`,
      );
    }

    if (this._merchantAccountId !== evidence.merchantAccountId) {
      throw new PaymentSettlementMismatchError(
        'Merchant account mismatch during payment verification.',
      );
    }

    if (!this._amount.equals(evidence.amount)) {
      throw new PaymentSettlementMismatchError(
        `Amount mismatch: expected ${this._amount.amountInToman} ${this._amount.currency}, received ${evidence.amount.amountInToman} ${evidence.amount.currency}.`,
      );
    }

    if (
      this._providerTransactionId !== null &&
      this._providerTransactionId !==
        evidence.transactionRef.providerTransactionId
    ) {
      throw new PaymentSettlementMismatchError(
        'Provider transaction ID does not match the initiated attempt transaction.',
      );
    }
  }

  get id(): string {
    return this.getId().getValue();
  }

  get paymentId(): string {
    return this._paymentId;
  }

  get initiationId(): string | null {
    return this._initiationId;
  }

  get refundedAmount(): PaymentMoney {
    return this._refundedAmount;
  }

  get merchantAccountId(): string {
    return this._merchantAccountId;
  }

  get provider(): GatewayProviderCode {
    return this._provider;
  }

  get credentialSecretRef(): string | null {
    return this._credentialSecretRef;
  }

  get credentialVersion(): number {
    return this._credentialVersion;
  }

  get attemptNumber(): number {
    return this._attemptNumber;
  }

  get status(): PaymentAttemptStatus {
    return this._status;
  }

  get amount(): PaymentMoney {
    return this._amount;
  }

  get currency(): PaymentCurrency {
    return this._amount.currency;
  }

  get routingDecisionMode(): RoutingDecisionMode {
    return this._routingDecisionMode;
  }

  get callbackTokenHash(): string {
    return this._callbackTokenHash;
  }

  get providerTransactionId(): string | null {
    return this._providerTransactionId;
  }

  get providerReference(): string | null {
    return this._providerReference;
  }

  get redirectUrl(): string | null {
    return this._redirectUrl;
  }

  get initiationStartedAt(): Date | null {
    return this._initiationStartedAt
      ? new Date(this._initiationStartedAt.getTime())
      : null;
  }

  get initiatedAt(): Date | null {
    return this._initiatedAt ? new Date(this._initiatedAt.getTime()) : null;
  }

  get verifiedAt(): Date | null {
    return this._verifiedAt ? new Date(this._verifiedAt.getTime()) : null;
  }

  get completedAt(): Date | null {
    return this._completedAt ? new Date(this._completedAt.getTime()) : null;
  }

  get lastUnknownAt(): Date | null {
    return this._lastUnknownAt ? new Date(this._lastUnknownAt.getTime()) : null;
  }

  get nextReconcileAt(): Date | null {
    return this._nextReconcileAt
      ? new Date(this._nextReconcileAt.getTime())
      : null;
  }

  get reconcileAttempts(): number {
    return this._reconcileAttempts;
  }

  get manualReviewRequiredAt(): Date | null {
    return this._manualReviewRequiredAt
      ? new Date(this._manualReviewRequiredAt.getTime())
      : null;
  }

  get escalationReason(): string | null {
    return this._escalationReason;
  }

  get failureCode(): string | null {
    return this._failureCode;
  }

  get failureMessage(): string | null {
    return this._failureMessage;
  }

  get lateSettlement(): boolean {
    return this._lateSettlement;
  }

  get version(): number {
    return this._version;
  }

  get createdAt(): Date {
    return new Date(this._createdAt.getTime());
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt.getTime());
  }
}
