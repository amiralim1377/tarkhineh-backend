import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import {
  PAYMENT_INITIATION_STATUS,
  type PaymentInitiationStatus,
} from '../types/payment.types.js';
import { IdempotencyKey } from '../value-objects/idempotency-key.vo.js';
import {
  assertPositiveVersion,
  assertValidPaymentTimestamp,
  normalizeOptionalPaymentText,
  normalizeRequiredPaymentText,
  sanitizeProviderText,
} from '../value-objects/payment-validation.helper.js';

export interface CreatePaymentInitiationOperationInput {
  readonly id?: UniqueId;
  readonly organizationId: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly paymentId: string;
  readonly idempotencyKey: IdempotencyKey;
  readonly requestFingerprint: string;
  readonly fingerprintVersion?: number;
  readonly leaseOwner: string;
  readonly leaseExpiresAt: Date;
  readonly replayExpiresAt: Date;
  readonly now: Date;
}

export interface ReconstitutePaymentInitiationOperationInput {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly paymentId: string;
  readonly idempotencyKey: IdempotencyKey;
  readonly requestFingerprint: string;
  readonly fingerprintVersion: number;
  readonly status: PaymentInitiationStatus;
  readonly finalAttemptId: string | null;
  readonly lastOutcomeCode: string | null;
  readonly leaseOwner: string | null;
  readonly leaseExpiresAt: Date | null;
  readonly completedAt: Date | null;
  readonly replayExpiresAt: Date;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly version: number;
}

export class PaymentInitiationOperation extends Entity<UniqueId> {
  private readonly _organizationId: string;
  private readonly _orderId: string;
  private readonly _customerId: string;
  private readonly _paymentId: string;
  private readonly _idempotencyKey: IdempotencyKey;
  private readonly _requestFingerprint: string;
  private readonly _fingerprintVersion: number;
  private _status: PaymentInitiationStatus;
  private _finalAttemptId: string | null;
  private _lastOutcomeCode: string | null;
  private _leaseOwner: string | null;
  private _leaseExpiresAt: Date | null;
  private _completedAt: Date | null;
  private readonly _replayExpiresAt: Date;
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private readonly _version: number;

  private constructor(props: ReconstitutePaymentInitiationOperationInput) {
    super(props.id);
    this._organizationId = props.organizationId;
    this._orderId = props.orderId;
    this._customerId = props.customerId;
    this._paymentId = props.paymentId;
    this._idempotencyKey = props.idempotencyKey;
    this._requestFingerprint = props.requestFingerprint;
    this._fingerprintVersion = props.fingerprintVersion;
    this._status = props.status;
    this._finalAttemptId = props.finalAttemptId;
    this._lastOutcomeCode = props.lastOutcomeCode;
    this._leaseOwner = props.leaseOwner;
    this._leaseExpiresAt = props.leaseExpiresAt;
    this._completedAt = props.completedAt;
    this._replayExpiresAt = props.replayExpiresAt;
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
    this._version = props.version;
  }

  static start(
    input: CreatePaymentInitiationOperationInput,
  ): PaymentInitiationOperation {
    const id = input.id ?? new UniqueId();
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const leaseExpiresAt = assertValidPaymentTimestamp(
      input.leaseExpiresAt,
      'leaseExpiresAt',
    );
    const replayExpiresAt = assertValidPaymentTimestamp(
      input.replayExpiresAt,
      'replayExpiresAt',
    );

    return new PaymentInitiationOperation({
      id,
      organizationId: normalizeRequiredPaymentText(
        input.organizationId,
        'organizationId',
        128,
      ),
      orderId: normalizeRequiredPaymentText(input.orderId, 'orderId', 128),
      customerId: normalizeRequiredPaymentText(
        input.customerId,
        'customerId',
        128,
      ),
      paymentId: normalizeRequiredPaymentText(
        input.paymentId,
        'paymentId',
        128,
      ),
      idempotencyKey: input.idempotencyKey,
      requestFingerprint: normalizeRequiredPaymentText(
        input.requestFingerprint,
        'requestFingerprint',
        128,
      ),
      fingerprintVersion: input.fingerprintVersion ?? 2,
      status: PAYMENT_INITIATION_STATUS.IN_PROGRESS,
      finalAttemptId: null,
      lastOutcomeCode: null,
      leaseOwner: normalizeRequiredPaymentText(
        input.leaseOwner,
        'leaseOwner',
        128,
      ),
      leaseExpiresAt,
      completedAt: null,
      replayExpiresAt,
      createdAt: now,
      updatedAt: now,
      version: 1,
    });
  }

  static reconstitute(
    input: ReconstitutePaymentInitiationOperationInput,
  ): PaymentInitiationOperation {
    assertPositiveVersion(input.version);
    if (!Object.values(PAYMENT_INITIATION_STATUS).includes(input.status)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.INVALID_DATA,
        `Invalid PaymentInitiationStatus "${String(input.status)}".`,
      );
    }
    return new PaymentInitiationOperation(input);
  }

  isLeaseExpired(nowInput: Date): boolean {
    if (this._status !== PAYMENT_INITIATION_STATUS.IN_PROGRESS) {
      return false;
    }
    if (!this._leaseExpiresAt) {
      return true;
    }
    return this._leaseExpiresAt.getTime() <= nowInput.getTime();
  }

  isReplayWindowExpired(nowInput: Date): boolean {
    return (
      this._status !== PAYMENT_INITIATION_STATUS.IN_PROGRESS &&
      this._replayExpiresAt.getTime() <= nowInput.getTime()
    );
  }

  extendForAttempt(input: {
    readonly attemptId: string;
    readonly leaseOwner: string;
    readonly leaseExpiresAt: Date;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._finalAttemptId = normalizeRequiredPaymentText(
      input.attemptId,
      'attemptId',
      128,
    );
    this._leaseOwner = normalizeRequiredPaymentText(
      input.leaseOwner,
      'leaseOwner',
      128,
    );
    this._leaseExpiresAt = assertValidPaymentTimestamp(
      input.leaseExpiresAt,
      'leaseExpiresAt',
    );
    this._updatedAt = now;
  }

  markCompleted(input: {
    readonly finalAttemptId: string;
    readonly outcomeCode: string;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._status = PAYMENT_INITIATION_STATUS.COMPLETED;
    this._finalAttemptId = normalizeRequiredPaymentText(
      input.finalAttemptId,
      'finalAttemptId',
      128,
    );
    this._lastOutcomeCode = sanitizeProviderText(input.outcomeCode, 100);
    this._leaseOwner = null;
    this._leaseExpiresAt = null;
    this._completedAt = now;
    this._updatedAt = now;
  }

  markFailed(input: {
    readonly finalAttemptId?: string | null;
    readonly failureCode?: string | null;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._status = PAYMENT_INITIATION_STATUS.FAILED;
    if (input.finalAttemptId !== undefined) {
      this._finalAttemptId = normalizeOptionalPaymentText(
        input.finalAttemptId,
        'finalAttemptId',
        128,
      );
    }
    this._lastOutcomeCode = sanitizeProviderText(input.failureCode, 100);
    this._leaseOwner = null;
    this._leaseExpiresAt = null;
    this._completedAt = now;
    this._updatedAt = now;
  }

  markRequiresReconciliation(input: {
    readonly finalAttemptId?: string | null;
    readonly reasonCode?: string | null;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    this._status = PAYMENT_INITIATION_STATUS.REQUIRES_RECONCILIATION;
    if (input.finalAttemptId !== undefined) {
      this._finalAttemptId = normalizeOptionalPaymentText(
        input.finalAttemptId,
        'finalAttemptId',
        128,
      );
    }
    this._lastOutcomeCode = sanitizeProviderText(input.reasonCode, 100);
    this._leaseOwner = null;
    this._leaseExpiresAt = null;
    this._updatedAt = now;
  }

  get id(): string {
    return this.getId().getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get orderId(): string {
    return this._orderId;
  }

  get customerId(): string {
    return this._customerId;
  }

  get paymentId(): string {
    return this._paymentId;
  }

  get idempotencyKey(): IdempotencyKey {
    return this._idempotencyKey;
  }

  get requestFingerprint(): string {
    return this._requestFingerprint;
  }

  get fingerprintVersion(): number {
    return this._fingerprintVersion;
  }

  get status(): PaymentInitiationStatus {
    return this._status;
  }

  get finalAttemptId(): string | null {
    return this._finalAttemptId;
  }

  get lastOutcomeCode(): string | null {
    return this._lastOutcomeCode;
  }

  get leaseOwner(): string | null {
    return this._leaseOwner;
  }

  get leaseExpiresAt(): Date | null {
    return this._leaseExpiresAt
      ? new Date(this._leaseExpiresAt.getTime())
      : null;
  }

  get completedAt(): Date | null {
    return this._completedAt ? new Date(this._completedAt.getTime()) : null;
  }

  get replayExpiresAt(): Date {
    return new Date(this._replayExpiresAt.getTime());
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
