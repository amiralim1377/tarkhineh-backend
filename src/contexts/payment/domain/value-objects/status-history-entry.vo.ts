import type {
  PaymentActorType,
  PaymentStatus,
  RefundStatus,
} from '../types/payment.types.js';
import {
  assertValidPaymentTimestamp,
  normalizeOptionalPaymentText,
} from './payment-validation.helper.js';

export class PaymentStatusHistoryEntry {
  private constructor(
    readonly fromStatus: PaymentStatus | null,
    readonly toStatus: PaymentStatus,
    readonly changedByActorType: PaymentActorType,
    readonly changedByUserId: string | null,
    readonly reason: string | null,
    private readonly _occurredAt: Date,
  ) {}

  static create(input: {
    readonly fromStatus: PaymentStatus | null;
    readonly toStatus: PaymentStatus;
    readonly changedByActorType: PaymentActorType;
    readonly changedByUserId: string | null;
    readonly reason?: string | null;
    readonly occurredAt: Date;
  }): PaymentStatusHistoryEntry {
    return new PaymentStatusHistoryEntry(
      input.fromStatus,
      input.toStatus,
      input.changedByActorType,
      normalizeOptionalPaymentText(input.changedByUserId, 'changedByUserId', 128),
      normalizeOptionalPaymentText(input.reason, 'reason', 500),
      assertValidPaymentTimestamp(input.occurredAt, 'occurredAt'),
    );
  }

  get occurredAt(): Date {
    return new Date(this._occurredAt.getTime());
  }
}

export class RefundStatusHistoryEntry {
  private constructor(
    readonly fromStatus: RefundStatus | null,
    readonly toStatus: RefundStatus,
    readonly changedByActorType: PaymentActorType,
    readonly changedByUserId: string | null,
    readonly reason: string | null,
    private readonly _occurredAt: Date,
  ) {}

  static create(input: {
    readonly fromStatus: RefundStatus | null;
    readonly toStatus: RefundStatus;
    readonly changedByActorType: PaymentActorType;
    readonly changedByUserId: string | null;
    readonly reason?: string | null;
    readonly occurredAt: Date;
  }): RefundStatusHistoryEntry {
    return new RefundStatusHistoryEntry(
      input.fromStatus,
      input.toStatus,
      input.changedByActorType,
      normalizeOptionalPaymentText(input.changedByUserId, 'changedByUserId', 128),
      normalizeOptionalPaymentText(input.reason, 'reason', 500),
      assertValidPaymentTimestamp(input.occurredAt, 'occurredAt'),
    );
  }

  get occurredAt(): Date {
    return new Date(this._occurredAt.getTime());
  }
}
