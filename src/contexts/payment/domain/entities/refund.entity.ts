import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  InvalidPaymentDataError,
  RefundApprovalRequiredError,
  RefundStateTransitionNotAllowedError,
} from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import type { PaymentDomainEvent } from '../events/payment-domain-events.js';
import {
  PAYMENT_ACTOR_TYPE,
  REFUND_CAPACITY_RESERVING_STATUSES,
  REFUND_SOURCE_TYPE,
  REFUND_STATUS,
  type PaymentActorType,
  type PaymentCurrency,
  type RefundSourceType,
  type RefundStatus,
} from '../types/payment.types.js';
import type { GatewayProviderCode } from '../value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../value-objects/idempotency-key.vo.js';
import type { PaymentMoney } from '../value-objects/payment-money.vo.js';
import {
  assertPositiveVersion,
  assertValidPaymentTimestamp,
  normalizeOptionalPaymentText,
  normalizeRequiredPaymentText,
  sanitizeProviderText,
} from '../value-objects/payment-validation.helper.js';
import { RefundStatusHistoryEntry } from '../value-objects/status-history-entry.vo.js';

export interface RequestRefundInput {
  readonly id?: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly paymentAttemptId: string;
  readonly provider: GatewayProviderCode;
  readonly merchantAccountId: string;
  readonly credentialSecretRef?: string | null;
  readonly credentialVersion?: number;
  readonly providerTransactionId: string;
  readonly sourceType: RefundSourceType;
  readonly sourceReferenceId?: string | null;
  readonly amount: PaymentMoney;
  readonly idempotencyKey: IdempotencyKey;
  readonly requestFingerprint: string;
  readonly reason?: string | null;
  readonly requestedByUserId: string;
  readonly requestedByActorType: PaymentActorType;
  readonly now: Date;
}

export interface ReconstituteRefundInput {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly paymentAttemptId: string;
  readonly provider: GatewayProviderCode;
  readonly merchantAccountId: string;
  readonly credentialSecretRef?: string | null;
  readonly credentialVersion?: number;
  readonly providerTransactionId: string;
  readonly providerRefundReference: string | null;
  readonly sourceType: RefundSourceType;
  readonly sourceReferenceId: string | null;
  readonly amount: PaymentMoney;
  readonly status: RefundStatus;
  readonly idempotencyKey: IdempotencyKey;
  readonly requestFingerprint: string;
  readonly reason: string | null;
  readonly requestedByUserId: string;
  readonly approvedByUserId: string | null;
  readonly approvedAt: Date | null;
  readonly approvalNote: string | null;
  readonly rejectedByUserId: string | null;
  readonly rejectedAt: Date | null;
  readonly rejectionReason: string | null;
  readonly manualReference: string | null;
  readonly manualResolutionNote: string | null;
  readonly manualResolvedByUserId: string | null;
  readonly executionAttempts: number;
  readonly reconcileAttempts: number;
  readonly nextReconcileAt: Date | null;
  readonly failureCode: string | null;
  readonly failureMessage: string | null;
  readonly requestedAt: Date;
  readonly completedAt: Date | null;
  readonly updatedAt: Date;
  readonly version: number;
  readonly statusHistory: readonly RefundStatusHistoryEntry[];
}

export class Refund extends Entity<UniqueId> {
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _orderId: string;
  private readonly _paymentId: string;
  private readonly _paymentAttemptId: string;
  private readonly _provider: GatewayProviderCode;
  private readonly _merchantAccountId: string;
  private readonly _credentialSecretRef: string | null;
  private readonly _credentialVersion: number;
  private readonly _providerTransactionId: string;
  private _providerRefundReference: string | null;
  private readonly _sourceType: RefundSourceType;
  private readonly _sourceReferenceId: string | null;
  private readonly _amount: PaymentMoney;
  private _status: RefundStatus;
  private readonly _idempotencyKey: IdempotencyKey;
  private readonly _requestFingerprint: string;
  private readonly _reason: string | null;
  private readonly _requestedByUserId: string;
  private _approvedByUserId: string | null;
  private _approvedAt: Date | null;
  private _approvalNote: string | null;
  private _rejectedByUserId: string | null;
  private _rejectedAt: Date | null;
  private _rejectionReason: string | null;
  private _manualReference: string | null;
  private _manualResolutionNote: string | null;
  private _manualResolvedByUserId: string | null;
  private _executionAttempts: number;
  private _reconcileAttempts: number;
  private _nextReconcileAt: Date | null;
  private _failureCode: string | null;
  private _failureMessage: string | null;
  private readonly _requestedAt: Date;
  private _completedAt: Date | null;
  private _updatedAt: Date;
  private readonly _version: number;
  private readonly _statusHistory: RefundStatusHistoryEntry[];
  private readonly _domainEvents: PaymentDomainEvent[] = [];

  private constructor(props: ReconstituteRefundInput) {
    super(props.id);
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._orderId = props.orderId;
    this._paymentId = props.paymentId;
    this._paymentAttemptId = props.paymentAttemptId;
    this._provider = props.provider;
    this._merchantAccountId = props.merchantAccountId;
    this._credentialSecretRef = props.credentialSecretRef ?? null;
    this._credentialVersion = props.credentialVersion ?? 1;
    this._providerTransactionId = props.providerTransactionId;
    this._providerRefundReference = props.providerRefundReference;
    this._sourceType = props.sourceType;
    this._sourceReferenceId = props.sourceReferenceId;
    this._amount = props.amount;
    this._status = props.status;
    this._idempotencyKey = props.idempotencyKey;
    this._requestFingerprint = props.requestFingerprint;
    this._reason = props.reason;
    this._requestedByUserId = props.requestedByUserId;
    this._approvedByUserId = props.approvedByUserId;
    this._approvedAt = props.approvedAt;
    this._approvalNote = props.approvalNote;
    this._rejectedByUserId = props.rejectedByUserId;
    this._rejectedAt = props.rejectedAt;
    this._rejectionReason = props.rejectionReason;
    this._manualReference = props.manualReference;
    this._manualResolutionNote = props.manualResolutionNote;
    this._manualResolvedByUserId = props.manualResolvedByUserId;
    this._executionAttempts = props.executionAttempts;
    this._reconcileAttempts = props.reconcileAttempts;
    this._nextReconcileAt = props.nextReconcileAt;
    this._failureCode = props.failureCode;
    this._failureMessage = props.failureMessage;
    this._requestedAt = props.requestedAt;
    this._completedAt = props.completedAt;
    this._updatedAt = props.updatedAt;
    this._version = props.version;
    this._statusHistory = [...props.statusHistory];
  }

  static request(input: RequestRefundInput): Refund {
    const id = input.id ?? new UniqueId();
    const now = assertValidPaymentTimestamp(input.now, 'now');
    if (!input.amount.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Refund amount must be positive.',
      );
    }
    if (!Object.values(REFUND_SOURCE_TYPE).includes(input.sourceType)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_INVALID,
        `Invalid refund sourceType "${String(input.sourceType)}".`,
      );
    }

    const reason = normalizeOptionalPaymentText(
      input.reason,
      'reason',
      500,
      PAYMENT_ERROR_CODE.REFUND_INVALID,
    );
    const requestedByUserId = normalizeRequiredPaymentText(
      input.requestedByUserId,
      'requestedByUserId',
      128,
      PAYMENT_ERROR_CODE.REFUND_INVALID,
    );

    const refund = new Refund({
      id,
      organizationId: normalizeRequiredPaymentText(
        input.organizationId,
        'organizationId',
        128,
      ),
      branchId: normalizeRequiredPaymentText(input.branchId, 'branchId', 128),
      orderId: normalizeRequiredPaymentText(input.orderId, 'orderId', 128),
      paymentId: normalizeRequiredPaymentText(input.paymentId, 'paymentId', 128),
      paymentAttemptId: normalizeRequiredPaymentText(
        input.paymentAttemptId,
        'paymentAttemptId',
        128,
      ),
      provider: input.provider,
      merchantAccountId: normalizeRequiredPaymentText(
        input.merchantAccountId,
        'merchantAccountId',
        128,
      ),
      credentialSecretRef: normalizeOptionalPaymentText(
        input.credentialSecretRef,
        'credentialSecretRef',
        128,
      ),
      credentialVersion:
        input.credentialVersion === undefined
          ? 1
          : assertPositiveVersion(input.credentialVersion),
      providerTransactionId: normalizeRequiredPaymentText(
        input.providerTransactionId,
        'providerTransactionId',
        191,
      ),
      providerRefundReference: null,
      sourceType: input.sourceType,
      sourceReferenceId: normalizeOptionalPaymentText(
        input.sourceReferenceId,
        'sourceReferenceId',
        128,
      ),
      amount: input.amount,
      status: REFUND_STATUS.REQUESTED,
      idempotencyKey: input.idempotencyKey,
      requestFingerprint: normalizeRequiredPaymentText(
        input.requestFingerprint,
        'requestFingerprint',
        128,
      ),
      reason,
      requestedByUserId,
      approvedByUserId: null,
      approvedAt: null,
      approvalNote: null,
      rejectedByUserId: null,
      rejectedAt: null,
      rejectionReason: null,
      manualReference: null,
      manualResolutionNote: null,
      manualResolvedByUserId: null,
      executionAttempts: 0,
      reconcileAttempts: 0,
      nextReconcileAt: null,
      failureCode: null,
      failureMessage: null,
      requestedAt: now,
      completedAt: null,
      updatedAt: now,
      version: 1,
      statusHistory: [
        RefundStatusHistoryEntry.create({
          fromStatus: null,
          toStatus: REFUND_STATUS.REQUESTED,
          changedByActorType: input.requestedByActorType,
          changedByUserId: requestedByUserId,
          reason,
          occurredAt: now,
        }),
      ],
    });

    refund._domainEvents.push({
      eventType: 'refund.requested',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: refund._organizationId,
      branchId: refund._branchId,
      orderId: refund._orderId,
      paymentId: refund._paymentId,
      aggregateType: 'Refund',
      aggregateId: refund.id,
      refundId: refund.id,
      paymentAttemptId: refund._paymentAttemptId,
      sourceType: refund._sourceType,
      amountInToman: refund._amount.amountInToman,
      currency: refund._amount.currency,
    });

    return refund;
  }

  static reconstitute(input: ReconstituteRefundInput): Refund {
    assertPositiveVersion(input.version);
    if (!input.amount.isPositive()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MONEY_INVALID,
        'Persisted Refund amount must be positive.',
      );
    }
    if (!Object.values(REFUND_STATUS).includes(input.status)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_INVALID,
        `Invalid Refund status "${String(input.status)}".`,
      );
    }
    return new Refund(input);
  }

  reservesCapacity(): boolean {
    return REFUND_CAPACITY_RESERVING_STATUSES.has(this._status);
  }

  approve(input: {
    readonly managerUserId: string;
    readonly note?: string | null;
    readonly now: Date;
  }): void {
    if (this._status !== REFUND_STATUS.REQUESTED) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.APPROVED,
      );
    }
    const managerUserId = normalizeRequiredPaymentText(
      input.managerUserId,
      'managerUserId',
      128,
      PAYMENT_ERROR_CODE.REFUND_INVALID,
    );
    const note = normalizeOptionalPaymentText(input.note, 'approvalNote', 500);
    const now = assertValidPaymentTimestamp(input.now, 'now');

    this._approvedByUserId = managerUserId;
    this._approvedAt = now;
    this._approvalNote = note;

    this.transition(
      REFUND_STATUS.APPROVED,
      PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      managerUserId,
      note,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.approved',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      approvedByUserId: managerUserId,
      amountInToman: this._amount.amountInToman,
    });
  }

  reject(input: {
    readonly managerUserId: string;
    readonly reason?: string | null;
    readonly now: Date;
  }): void {
    if (this._status !== REFUND_STATUS.REQUESTED) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.REJECTED,
      );
    }
    const managerUserId = normalizeRequiredPaymentText(
      input.managerUserId,
      'managerUserId',
      128,
      PAYMENT_ERROR_CODE.REFUND_INVALID,
    );
    const reason = normalizeOptionalPaymentText(
      input.reason,
      'rejectionReason',
      500,
    );
    const now = assertValidPaymentTimestamp(input.now, 'now');

    this._rejectedByUserId = managerUserId;
    this._rejectedAt = now;
    this._rejectionReason = reason;
    this._completedAt = now;

    this.transition(
      REFUND_STATUS.REJECTED,
      PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      managerUserId,
      reason,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.rejected',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      rejectedByUserId: managerUserId,
      reason,
    });
  }

  cancel(input: {
    readonly actorUserId: string;
    readonly actorType: PaymentActorType;
    readonly reason?: string | null;
    readonly now: Date;
  }): void {
    if (
      this._status !== REFUND_STATUS.REQUESTED &&
      this._status !== REFUND_STATUS.APPROVED
    ) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.CANCELLED,
        'Only REQUESTED or APPROVED refunds prior to execution can be cancelled.',
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const reason = normalizeOptionalPaymentText(input.reason, 'reason', 500);
    this._completedAt = now;

    this.transition(
      REFUND_STATUS.CANCELLED,
      input.actorType,
      input.actorUserId,
      reason,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.cancelled',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      reason,
    });
  }

  startExecution(nowInput: Date, staleLeaseSeconds = 120): void {
    if (!this._approvedByUserId || !this._approvedAt) {
      throw new RefundApprovalRequiredError(this.id);
    }
    if (this._status !== REFUND_STATUS.APPROVED) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.PROCESSING,
      );
    }

    const now = assertValidPaymentTimestamp(nowInput, 'now');
    const boundedLeaseSeconds = Math.max(1, Math.trunc(staleLeaseSeconds));
    this._executionAttempts += 1;
    this._failureCode = null;
    this._failureMessage = null;
    this._nextReconcileAt = new Date(
      now.getTime() + boundedLeaseSeconds * 1000,
    );

    this.transition(
      REFUND_STATUS.PROCESSING,
      PAYMENT_ACTOR_TYPE.SYSTEM,
      null,
      'EXECUTION_STARTED',
      now,
    );
  }

  isStaleProcessing(nowInput: Date, staleBeforeInput: Date): boolean {
    if (this._status !== REFUND_STATUS.PROCESSING) {
      return false;
    }
    const now = assertValidPaymentTimestamp(nowInput, 'now');
    const staleBefore = assertValidPaymentTimestamp(
      staleBeforeInput,
      'staleBefore',
    );
    if (this._nextReconcileAt) {
      return this._nextReconcileAt.getTime() <= now.getTime();
    }
    return this._updatedAt.getTime() <= staleBefore.getTime();
  }

  claimInquiryLease(leaseUntilInput: Date, nowInput: Date): void {
    if (this._status !== REFUND_STATUS.UNKNOWN) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.UNKNOWN,
        'Only an UNKNOWN refund can claim a reconciliation inquiry lease.',
      );
    }
    this._nextReconcileAt = assertValidPaymentTimestamp(
      leaseUntilInput,
      'leaseUntil',
    );
    this._updatedAt = assertValidPaymentTimestamp(nowInput, 'now');
  }

  requireManualHandling(input: {
    readonly reason: string;
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly now: Date;
  }): void {
    if (!this._approvedByUserId || !this._approvedAt) {
      throw new RefundApprovalRequiredError(this.id);
    }
    if (
      this._status !== REFUND_STATUS.APPROVED &&
      this._status !== REFUND_STATUS.PROCESSING &&
      this._status !== REFUND_STATUS.UNKNOWN &&
      this._status !== REFUND_STATUS.FAILED
    ) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.MANUAL_ACTION_REQUIRED,
      );
    }
    const reason = normalizeRequiredPaymentText(
      input.reason,
      'manualHandlingReason',
      500,
    );
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._nextReconcileAt = null;
    this._failureMessage = reason;

    this.transition(
      REFUND_STATUS.MANUAL_ACTION_REQUIRED,
      input.actorType,
      input.actorUserId ?? null,
      reason,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.manual_action_required',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      provider: this._provider.value,
      reason,
    });
  }

  markSucceeded(input: {
    readonly providerRefundReference?: string | null;
    readonly now: Date;
  }): void {
    if (this._status === REFUND_STATUS.SUCCEEDED) {
      return;
    }
    if (
      this._status !== REFUND_STATUS.PROCESSING &&
      this._status !== REFUND_STATUS.UNKNOWN &&
      this._status !== REFUND_STATUS.MANUAL_ACTION_REQUIRED
    ) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.SUCCEEDED,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._providerRefundReference =
      sanitizeProviderText(input.providerRefundReference, 191) ??
      this._providerRefundReference;
    this._nextReconcileAt = null;
    this._failureCode = null;
    this._failureMessage = null;
    this._completedAt = now;

    this.transition(
      REFUND_STATUS.SUCCEEDED,
      PAYMENT_ACTOR_TYPE.PROVIDER,
      null,
      null,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.succeeded',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      paymentAttemptId: this._paymentAttemptId,
      provider: this._provider.value,
      merchantAccountId: this._merchantAccountId,
      providerRefundReference: this._providerRefundReference,
      amountInToman: this._amount.amountInToman,
      currency: this._amount.currency,
      manualCompletion: false,
    });
  }

  completeManually(input: {
    readonly managerUserId: string;
    readonly manualReference: string;
    readonly note?: string | null;
    readonly now: Date;
  }): void {
    if (this._status !== REFUND_STATUS.MANUAL_ACTION_REQUIRED) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.SUCCEEDED,
        'Manual completion is allowed only when status is MANUAL_ACTION_REQUIRED.',
      );
    }
    const managerUserId = normalizeRequiredPaymentText(
      input.managerUserId,
      'managerUserId',
      128,
    );
    const manualReference = normalizeRequiredPaymentText(
      input.manualReference,
      'manualReference',
      191,
    );
    const note = normalizeOptionalPaymentText(
      input.note,
      'manualResolutionNote',
      500,
    );
    const now = assertValidPaymentTimestamp(input.now, 'now');

    this._manualReference = manualReference;
    this._manualResolutionNote = note;
    this._manualResolvedByUserId = managerUserId;
    this._completedAt = now;

    this.transition(
      REFUND_STATUS.SUCCEEDED,
      PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      managerUserId,
      note ?? manualReference,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.succeeded',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      paymentAttemptId: this._paymentAttemptId,
      provider: this._provider.value,
      merchantAccountId: this._merchantAccountId,
      providerRefundReference: null,
      amountInToman: this._amount.amountInToman,
      currency: this._amount.currency,
      manualCompletion: true,
    });
  }

  markFailed(input: {
    readonly failureCode?: string | null;
    readonly failureMessage?: string | null;
    readonly actorType?: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly now: Date;
  }): void {
    if (
      this._status !== REFUND_STATUS.PROCESSING &&
      this._status !== REFUND_STATUS.UNKNOWN &&
      this._status !== REFUND_STATUS.MANUAL_ACTION_REQUIRED
    ) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.FAILED,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._failureCode = sanitizeProviderText(input.failureCode, 100);
    this._failureMessage = sanitizeProviderText(input.failureMessage, 500);
    this._nextReconcileAt = null;
    this._completedAt = now;

    this.transition(
      REFUND_STATUS.FAILED,
      input.actorType ?? PAYMENT_ACTOR_TYPE.PROVIDER,
      input.actorUserId ?? null,
      this._failureCode,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.failed',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      failureCode: this._failureCode,
    });
  }

  markUnknown(input: {
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly nextReconcileAt: Date;
    readonly now: Date;
  }): void {
    if (
      this._status !== REFUND_STATUS.PROCESSING &&
      this._status !== REFUND_STATUS.UNKNOWN
    ) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.UNKNOWN,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const wasAlreadyUnknown = this._status === REFUND_STATUS.UNKNOWN;
    this._failureCode =
      sanitizeProviderText(input.reasonCode, 100) ?? this._failureCode;
    this._failureMessage =
      sanitizeProviderText(input.reasonMessage, 500) ?? this._failureMessage;
    this._nextReconcileAt = assertValidPaymentTimestamp(
      input.nextReconcileAt,
      'nextReconcileAt',
    );
    if (wasAlreadyUnknown) {
      this._reconcileAttempts += 1;
      this._updatedAt = now;
      return;
    }

    this.transition(
      REFUND_STATUS.UNKNOWN,
      PAYMENT_ACTOR_TYPE.SYSTEM,
      null,
      this._failureCode,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.unknown',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      reasonCode: this._failureCode,
    });
  }

  /**
   * Escalates an exhausted UNKNOWN refund explicitly to MANUAL_ACTION_REQUIRED
   * after max reconciliation retries, preserving capacity and audit trail without
   * falsely treating an unresolved payout as FAILED.
   */
  escalateUnknownToManualHandling(input: {
    readonly reasonCode?: string | null;
    readonly reasonMessage?: string | null;
    readonly now: Date;
  }): void {
    if (this._status === REFUND_STATUS.MANUAL_ACTION_REQUIRED) {
      return;
    }
    if (this._status !== REFUND_STATUS.UNKNOWN) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.MANUAL_ACTION_REQUIRED,
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._reconcileAttempts += 1;
    this._failureCode =
      sanitizeProviderText(input.reasonCode, 100) ?? this._failureCode;
    const reasonText =
      sanitizeProviderText(input.reasonMessage, 500) ??
      'MAX_RECONCILE_ATTEMPTS_EXHAUSTED';
    this._failureMessage = reasonText;
    this._nextReconcileAt = null;

    this.transition(
      REFUND_STATUS.MANUAL_ACTION_REQUIRED,
      PAYMENT_ACTOR_TYPE.SYSTEM,
      null,
      reasonText,
      now,
    );

    this._domainEvents.push({
      eventType: 'refund.manual_action_required',
      schemaVersion: 1,
      occurredAt: now,
      organizationId: this._organizationId,
      branchId: this._branchId,
      orderId: this._orderId,
      paymentId: this._paymentId,
      aggregateType: 'Refund',
      aggregateId: this.id,
      refundId: this.id,
      provider: this._provider.value,
      reason: reasonText,
    });
  }

  reopenForRetry(input: {
    readonly managerUserId: string;
    readonly now: Date;
  }): void {
    if (!this._approvedByUserId || !this._approvedAt) {
      throw new RefundApprovalRequiredError(this.id);
    }
    if (this._status !== REFUND_STATUS.FAILED) {
      throw new RefundStateTransitionNotAllowedError(
        this._status,
        REFUND_STATUS.APPROVED,
        'Only a FAILED refund can be reopened for retry.',
      );
    }
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._completedAt = null;
    this._failureCode = null;
    this._failureMessage = null;
    this.transition(
      REFUND_STATUS.APPROVED,
      PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      input.managerUserId,
      'REOPENED_FOR_RETRY',
      now,
    );
  }

  pullDomainEvents(): readonly PaymentDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents.length = 0;
    return Object.freeze(events);
  }

  private transition(
    toStatus: RefundStatus,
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
        RefundStatusHistoryEntry.create({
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

  get paymentId(): string {
    return this._paymentId;
  }

  get paymentAttemptId(): string {
    return this._paymentAttemptId;
  }

  get provider(): GatewayProviderCode {
    return this._provider;
  }

  get merchantAccountId(): string {
    return this._merchantAccountId;
  }

  get credentialSecretRef(): string | null {
    return this._credentialSecretRef;
  }

  get credentialVersion(): number {
    return this._credentialVersion;
  }

  get providerTransactionId(): string {
    return this._providerTransactionId;
  }

  get providerRefundReference(): string | null {
    return this._providerRefundReference;
  }

  get sourceType(): RefundSourceType {
    return this._sourceType;
  }

  get sourceReferenceId(): string | null {
    return this._sourceReferenceId;
  }

  get amount(): PaymentMoney {
    return this._amount;
  }

  get currency(): PaymentCurrency {
    return this._amount.currency;
  }

  get status(): RefundStatus {
    return this._status;
  }

  get idempotencyKey(): IdempotencyKey {
    return this._idempotencyKey;
  }

  get requestFingerprint(): string {
    return this._requestFingerprint;
  }

  get reason(): string | null {
    return this._reason;
  }

  get requestedByUserId(): string {
    return this._requestedByUserId;
  }

  get approvedByUserId(): string | null {
    return this._approvedByUserId;
  }

  get approvedAt(): Date | null {
    return this._approvedAt ? new Date(this._approvedAt.getTime()) : null;
  }

  get approvalNote(): string | null {
    return this._approvalNote;
  }

  get rejectedByUserId(): string | null {
    return this._rejectedByUserId;
  }

  get rejectedAt(): Date | null {
    return this._rejectedAt ? new Date(this._rejectedAt.getTime()) : null;
  }

  get rejectionReason(): string | null {
    return this._rejectionReason;
  }

  get manualReference(): string | null {
    return this._manualReference;
  }

  get manualResolutionNote(): string | null {
    return this._manualResolutionNote;
  }

  get manualResolvedByUserId(): string | null {
    return this._manualResolvedByUserId;
  }

  get executionAttempts(): number {
    return this._executionAttempts;
  }

  get reconcileAttempts(): number {
    return this._reconcileAttempts;
  }

  get nextReconcileAt(): Date | null {
    return this._nextReconcileAt
      ? new Date(this._nextReconcileAt.getTime())
      : null;
  }

  get failureCode(): string | null {
    return this._failureCode;
  }

  get failureMessage(): string | null {
    return this._failureMessage;
  }

  get requestedAt(): Date {
    return new Date(this._requestedAt.getTime());
  }

  get completedAt(): Date | null {
    return this._completedAt ? new Date(this._completedAt.getTime()) : null;
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt.getTime());
  }

  get version(): number {
    return this._version;
  }

  get statusHistory(): readonly RefundStatusHistoryEntry[] {
    return Object.freeze([...this._statusHistory]);
  }
}
