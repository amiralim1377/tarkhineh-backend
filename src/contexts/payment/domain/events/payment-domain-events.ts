import type {
  PaymentActorType,
  PaymentCurrency,
  RefundSourceType,
} from '../types/payment.types.js';

export interface BasePaymentDomainEvent {
  readonly eventType: string;
  readonly schemaVersion: 1;
  readonly occurredAt: Date;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly aggregateType: 'Payment' | 'Refund';
  readonly aggregateId: string;
}

export interface PaymentCreatedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.created';
  readonly aggregateType: 'Payment';
  readonly pricingQuoteId: string;
  readonly payableAmountInToman: number;
  readonly orderPayableAmountInToman: number;
  readonly gatewayFeeAmountInToman: number;
  readonly currency: PaymentCurrency;
  readonly expiresAt: Date;
}

export interface PaymentAttemptCreatedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.attempt_created';
  readonly aggregateType: 'Payment';
  readonly attemptId: string;
  readonly attemptNumber: number;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly amountInToman: number;
}

export interface PaymentAttemptFailedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.attempt_failed';
  readonly aggregateType: 'Payment';
  readonly attemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly failureCode: string | null;
}

export interface PaymentRequiresReconciliationEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.requires_reconciliation';
  readonly aggregateType: 'Payment';
  readonly attemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly reasonCode: string | null;
}

export interface PaymentAttemptManualReviewRequiredEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.attempt_manual_review_required';
  readonly aggregateType: 'Payment';
  readonly attemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly reconcileAttempts: number;
  readonly escalationReason: string | null;
}

export interface PaymentSucceededEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.succeeded';
  readonly aggregateType: 'Payment';
  readonly attemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly providerTransactionId: string;
  readonly amountInToman: number;
  readonly currency: PaymentCurrency;
  readonly lateSettlement: boolean;
}

export interface PaymentFailedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.failed';
  readonly aggregateType: 'Payment';
  readonly reason: string | null;
}

export interface PaymentCancelledEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.cancelled';
  readonly aggregateType: 'Payment';
  readonly actorType: PaymentActorType;
  readonly actorUserId: string | null;
  readonly reason: string | null;
}

export interface PaymentExpiredEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.expired';
  readonly aggregateType: 'Payment';
}

export interface PaymentReopenedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.reopened';
  readonly aggregateType: 'Payment';
  readonly fromStatus: string;
  readonly reason: string | null;
  readonly expiresAt: Date;
}

export interface PaymentExcessSettledEvent extends BasePaymentDomainEvent {
  readonly eventType: 'payment.excess_settled';
  readonly aggregateType: 'Payment';
  readonly attemptId: string;
  readonly authoritativeSucceededAttemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly providerTransactionId: string;
  readonly amountInToman: number;
  readonly currency: PaymentCurrency;
  readonly lateSettlement: boolean;
}

export interface RefundRequestedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.requested';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly paymentAttemptId: string;
  readonly sourceType: RefundSourceType;
  readonly amountInToman: number;
  readonly currency: PaymentCurrency;
}

export interface RefundApprovedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.approved';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly approvedByUserId: string;
  readonly amountInToman: number;
}

export interface RefundRejectedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.rejected';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly rejectedByUserId: string;
  readonly reason: string | null;
}

export interface RefundCancelledEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.cancelled';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly reason: string | null;
}

export interface RefundUnknownEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.unknown';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly reasonCode: string | null;
}

export interface RefundManualActionRequiredEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.manual_action_required';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly provider: string;
  readonly reason: string;
}

export interface RefundSucceededEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.succeeded';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly paymentAttemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly providerRefundReference: string | null;
  readonly amountInToman: number;
  readonly currency: PaymentCurrency;
  readonly manualCompletion: boolean;
}

export interface RefundFailedEvent extends BasePaymentDomainEvent {
  readonly eventType: 'refund.failed';
  readonly aggregateType: 'Refund';
  readonly refundId: string;
  readonly failureCode: string | null;
}

export type PaymentDomainEvent =
  | PaymentCreatedEvent
  | PaymentAttemptCreatedEvent
  | PaymentAttemptFailedEvent
  | PaymentRequiresReconciliationEvent
  | PaymentAttemptManualReviewRequiredEvent
  | PaymentSucceededEvent
  | PaymentFailedEvent
  | PaymentCancelledEvent
  | PaymentExpiredEvent
  | PaymentReopenedEvent
  | PaymentExcessSettledEvent
  | RefundRequestedEvent
  | RefundApprovedEvent
  | RefundRejectedEvent
  | RefundCancelledEvent
  | RefundUnknownEvent
  | RefundManualActionRequiredEvent
  | RefundSucceededEvent
  | RefundFailedEvent;
