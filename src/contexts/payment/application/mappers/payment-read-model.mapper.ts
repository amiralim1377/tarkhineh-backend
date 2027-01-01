import type { MerchantAccount } from '../../domain/entities/merchant-account.entity.js';
import type { PaymentAttempt } from '../../domain/entities/payment-attempt.entity.js';
import type { PaymentInitiationOperation } from '../../domain/entities/payment-initiation-operation.entity.js';
import type { Payment } from '../../domain/entities/payment.entity.js';
import type { PaymentRoutingPolicy } from '../../domain/entities/payment-routing-policy.entity.js';
import type { Refund } from '../../domain/entities/refund.entity.js';
import { PAYMENT_ATTEMPT_STATUS } from '../../domain/types/payment.types.js';
import type {
  MerchantAccountReadModel,
  PaymentAttemptReadModel,
  PaymentReadModel,
  PaymentRoutingPolicyReadModel,
  RefundReadModel,
} from '../read-models/payment.read-models.js';

export class PaymentReadModelMapper {
  static toAttemptReadModel(
    attempt: PaymentAttempt,
    options?: { readonly redactRedirectUrl?: boolean },
  ): PaymentAttemptReadModel {
    const redirectUrl = options?.redactRedirectUrl ? null : attempt.redirectUrl;
    return {
      id: attempt.id,
      paymentId: attempt.paymentId,
      initiationId: attempt.initiationId,
      merchantAccountId: attempt.merchantAccountId,
      provider: attempt.provider.value,
      credentialVersion: attempt.credentialVersion,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      amountInToman: attempt.amount.amountInToman,
      refundedExcessAmountInToman: attempt.refundedAmount.amountInToman,
      currency: attempt.currency,
      routingDecisionMode: attempt.routingDecisionMode,
      providerTransactionId: attempt.providerTransactionId,
      providerReference: attempt.providerReference,
      redirectUrl,
      initiatedAt: attempt.initiatedAt,
      verifiedAt: attempt.verifiedAt,
      completedAt: attempt.completedAt,
      failureCode: attempt.failureCode,
      failureMessage: attempt.failureMessage,
      lateSettlement: attempt.lateSettlement,
      reconcileAttempts: attempt.reconcileAttempts,
      nextReconcileAt: attempt.nextReconcileAt,
      manualReviewRequiredAt: attempt.manualReviewRequiredAt,
      escalationReason: attempt.escalationReason,
      version: attempt.version,
      createdAt: attempt.createdAt,
      updatedAt: attempt.updatedAt,
    };
  }

  static toPaymentReadModel(
    payment: Payment,
    options?: {
      readonly initiationOperation?: PaymentInitiationOperation | null;
      readonly isReplay?: boolean;
      readonly redactExpiredRedirects?: boolean;
      readonly now?: Date;
    },
  ): PaymentReadModel {
    const sanitizeRedirects = options?.redactExpiredRedirects ?? true;
    const referenceNow = options?.now ?? new Date();
    const isPaymentExpired =
      payment.expiresAt.getTime() <= referenceNow.getTime();
    return {
      id: payment.id,
      organizationId: payment.organizationId,
      branchId: payment.branchId,
      orderId: payment.orderId,
      customerId: payment.customerId,
      pricingQuoteId: payment.pricingQuoteId,
      orderPayableAmountInToman: payment.orderPayableAmount.amountInToman,
      gatewayFeeAmountInToman: payment.gatewayFeeAmount.amountInToman,
      payableAmountInToman: payment.payableAmount.amountInToman,
      refundedAmountInToman: payment.refundedAmount.amountInToman,
      remainingRefundableAmountInToman:
        payment.getRemainingRefundableAmount().amountInToman,
      currency: payment.currency,
      status: payment.status,
      expiresAt: payment.expiresAt,
      succeededAt: payment.succeededAt,
      succeededAttemptId: payment.succeededAttemptId,
      lateSettlement: payment.lateSettlement,
      ...(options?.initiationOperation
        ? {
            initiation: {
              initiationId: options.initiationOperation.id,
              status: options.initiationOperation.status,
              finalAttemptId: options.initiationOperation.finalAttemptId,
              replay: Boolean(options.isReplay),
            },
          }
        : {}),
      attempts: payment.attempts.map((attempt) =>
        PaymentReadModelMapper.toAttemptReadModel(attempt, {
          redactRedirectUrl:
            sanitizeRedirects &&
            (attempt.status !== PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER ||
              payment.isSettled() ||
              isPaymentExpired),
        }),
      ),
      version: payment.version,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    };
  }

  static toMerchantAccountReadModel(
    account: MerchantAccount,
    credentialConfigured: boolean,
  ): MerchantAccountReadModel {
    // Never expose credentialSecretRef or env var names in read models.
    return {
      id: account.id,
      organizationId: account.organizationId,
      ownerType: 'ORGANIZATION',
      provider: account.provider.value,
      displayName: account.displayName,
      environment: account.environment,
      credentialConfigured,
      activeCredentialVersion: account.activeCredentialVersion,
      branchEligibilityMode: account.branchEligibilityMode,
      allowedBranchIds: [...account.allowedBranchIds],
      status: account.status,
      version: account.version,
      createdAt: account.createdAt,
      updatedAt: account.updatedAt,
    };
  }

  static toRoutingPolicyReadModel(
    policy: PaymentRoutingPolicy,
  ): PaymentRoutingPolicyReadModel {
    return {
      id: policy.id,
      organizationId: policy.organizationId,
      ownerType: policy.ownerType,
      ownerBranchId: policy.ownerBranchId,
      configurationMode: policy.configurationMode,
      selectionMode: policy.selectionMode,
      routingStrategy: policy.routingStrategy,
      entries: policy.entries.map((entry) => ({
        merchantAccountId: entry.merchantAccountId,
        priority: entry.priority,
        customerSelectable: entry.customerSelectable,
        automaticEligible: entry.automaticEligible,
        enabled: entry.enabled,
      })),
      version: policy.version,
      updatedAt: policy.updatedAt,
    };
  }

  static toRefundReadModel(refund: Refund): RefundReadModel {
    return {
      id: refund.id,
      organizationId: refund.organizationId,
      branchId: refund.branchId,
      orderId: refund.orderId,
      paymentId: refund.paymentId,
      paymentAttemptId: refund.paymentAttemptId,
      provider: refund.provider.value,
      merchantAccountId: refund.merchantAccountId,
      credentialVersion: refund.credentialVersion,
      providerTransactionId: refund.providerTransactionId,
      providerRefundReference: refund.providerRefundReference,
      sourceType: refund.sourceType,
      sourceReferenceId: refund.sourceReferenceId,
      amountInToman: refund.amount.amountInToman,
      currency: refund.currency,
      status: refund.status,
      reason: refund.reason,
      requestedByUserId: refund.requestedByUserId,
      approvedByUserId: refund.approvedByUserId,
      approvedAt: refund.approvedAt,
      approvalNote: refund.approvalNote,
      rejectedByUserId: refund.rejectedByUserId,
      rejectedAt: refund.rejectedAt,
      rejectionReason: refund.rejectionReason,
      manualReference: refund.manualReference,
      manualResolutionNote: refund.manualResolutionNote,
      manualResolvedByUserId: refund.manualResolvedByUserId,
      executionAttempts: refund.executionAttempts,
      reconcileAttempts: refund.reconcileAttempts,
      nextReconcileAt: refund.nextReconcileAt,
      failureCode: refund.failureCode,
      failureMessage: refund.failureMessage,
      requestedAt: refund.requestedAt,
      completedAt: refund.completedAt,
      updatedAt: refund.updatedAt,
      version: refund.version,
    };
  }
}
