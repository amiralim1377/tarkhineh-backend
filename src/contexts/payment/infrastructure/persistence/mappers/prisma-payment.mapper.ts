import type { Prisma } from '../../../../../generated/prisma/client.js';
import { UniqueId } from '../../../../../shared/domain/value-objects/unique-id.vo.js';
import { MerchantAccount } from '../../../domain/entities/merchant-account.entity.js';
import { PaymentAttempt } from '../../../domain/entities/payment-attempt.entity.js';
import { PaymentInitiationOperation } from '../../../domain/entities/payment-initiation-operation.entity.js';
import { Payment } from '../../../domain/entities/payment.entity.js';
import { PaymentRoutingPolicy } from '../../../domain/entities/payment-routing-policy.entity.js';
import { Refund } from '../../../domain/entities/refund.entity.js';
import { CredentialSecretRef } from '../../../domain/value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from '../../../domain/value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../../../domain/value-objects/idempotency-key.vo.js';
import { PaymentDeadline } from '../../../domain/value-objects/payment-deadline.vo.js';
import { PaymentMoney } from '../../../domain/value-objects/payment-money.vo.js';
import { RoutingEntry } from '../../../domain/value-objects/routing-entry.vo.js';
import {
  PaymentStatusHistoryEntry,
  RefundStatusHistoryEntry,
} from '../../../domain/value-objects/status-history-entry.vo.js';

export const PAYMENT_AGGREGATE_INCLUDE = {
  attempts: {
    orderBy: { attemptNumber: 'asc' },
  },
  statusHistory: {
    orderBy: { sequence: 'asc' },
  },
} as const satisfies Prisma.PaymentInclude;

export type PrismaPaymentWithRelations = Prisma.PaymentGetPayload<{
  include: typeof PAYMENT_AGGREGATE_INCLUDE;
}>;

export const ROUTING_POLICY_INCLUDE = {
  entries: {
    orderBy: [{ priority: 'asc' }, { merchantAccountId: 'asc' }],
  },
} as const satisfies Prisma.PaymentRoutingPolicyInclude;

export type PrismaRoutingPolicyWithEntries =
  Prisma.PaymentRoutingPolicyGetPayload<{
    include: typeof ROUTING_POLICY_INCLUDE;
  }>;

export const REFUND_AGGREGATE_INCLUDE = {
  statusHistory: {
    orderBy: { sequence: 'asc' },
  },
} as const satisfies Prisma.RefundInclude;

export type PrismaRefundWithRelations = Prisma.RefundGetPayload<{
  include: typeof REFUND_AGGREGATE_INCLUDE;
}>;

export class PrismaPaymentMapper {
  static paymentToDomain(record: PrismaPaymentWithRelations): Payment {
    const currency = record.currency;
    const attempts = record.attempts.map((a) =>
      PaymentAttempt.reconstitute({
        id: new UniqueId(a.id),
        paymentId: a.paymentId,
        initiationId: a.initiationId,
        merchantAccountId: a.merchantAccountId,
        provider: GatewayProviderCode.create(a.provider),
        credentialSecretRef: a.credentialSecretRef,
        credentialVersion: a.credentialVersion,
        attemptNumber: a.attemptNumber,
        status: a.status,
        amount: PaymentMoney.fromBigIntToman(
          a.amountInToman,
          'attempt.amountInToman',
          a.currency,
        ),
        refundedAmount: PaymentMoney.fromBigIntToman(
          a.refundedAmountInToman,
          'attempt.refundedAmountInToman',
          a.currency,
        ),
        routingDecisionMode: a.routingDecisionMode,
        callbackTokenHash: a.callbackTokenHash,
        providerTransactionId: a.providerTransactionId,
        providerReference: a.providerReference,
        redirectUrl: a.redirectUrl,
        initiationStartedAt: a.initiationStartedAt,
        initiatedAt: a.initiatedAt,
        verifiedAt: a.verifiedAt,
        completedAt: a.completedAt,
        lastUnknownAt: a.lastUnknownAt,
        nextReconcileAt: a.nextReconcileAt,
        reconcileAttempts: a.reconcileAttempts,
        manualReviewRequiredAt: a.manualReviewRequiredAt,
        escalationReason: a.escalationReason,
        failureCode: a.failureCode,
        failureMessage: a.failureMessage,
        lateSettlement: a.lateSettlement,
        version: a.version,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      }),
    );

    const statusHistory = record.statusHistory.map((h) =>
      PaymentStatusHistoryEntry.create({
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        changedByActorType: h.changedByActorType,
        changedByUserId: h.changedByUserId,
        reason: h.reason,
        occurredAt: h.occurredAt,
      }),
    );

    return Payment.reconstitute({
      id: new UniqueId(record.id),
      organizationId: record.organizationId,
      branchId: record.branchId,
      orderId: record.orderId,
      customerId: record.customerId,
      pricingQuoteId: record.pricingQuoteId,
      orderPayableAmount: PaymentMoney.fromBigIntToman(
        record.orderPayableAmountInToman,
        'orderPayableAmountInToman',
        currency,
      ),
      gatewayFeeAmount: PaymentMoney.fromBigIntToman(
        record.gatewayFeeAmountInToman,
        'gatewayFeeAmountInToman',
        currency,
      ),
      payableAmount: PaymentMoney.fromBigIntToman(
        record.payableAmountInToman,
        'payableAmountInToman',
        currency,
      ),
      refundedAmount: PaymentMoney.fromBigIntToman(
        record.refundedAmountInToman,
        'refundedAmountInToman',
        currency,
      ),
      status: record.status,
      idempotencyKey: record.idempotencyKey
        ? IdempotencyKey.create(record.idempotencyKey)
        : null,
      requestFingerprint: record.requestFingerprint,
      deadline: PaymentDeadline.create(record.expiresAt),
      succeededAt: record.succeededAt,
      succeededAttemptId: record.succeededAttemptId,
      lateSettlement: record.lateSettlement,
      attempts,
      statusHistory,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      version: record.version,
    });
  }

  static merchantAccountToDomain(
    record: Prisma.MerchantAccountModel,
  ): MerchantAccount {
    return MerchantAccount.reconstitute({
      id: new UniqueId(record.id),
      organizationId: record.organizationId,
      ownerType: record.ownerType,
      ownerBranchId: null,
      provider: GatewayProviderCode.create(record.provider),
      displayName: record.displayName,
      environment: record.environment,
      credentialSecretRef: CredentialSecretRef.create(
        record.credentialSecretRef,
      ),
      activeCredentialVersion: record.activeCredentialVersion,
      branchEligibilityMode: record.branchEligibilityMode,
      allowedBranchIds: record.allowedBranchIds,
      status: record.status,
      version: record.version,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static routingPolicyToDomain(
    record: PrismaRoutingPolicyWithEntries,
  ): PaymentRoutingPolicy {
    return PaymentRoutingPolicy.reconstitute({
      id: new UniqueId(record.id),
      organizationId: record.organizationId,
      ownerType: record.ownerType,
      ownerBranchId: record.ownerBranchId,
      configurationMode: record.configurationMode,
      selectionMode: record.selectionMode,
      routingStrategy: record.routingStrategy,
      entries: record.entries.map((entry) =>
        RoutingEntry.create({
          merchantAccountId: entry.merchantAccountId,
          priority: entry.priority,
          customerSelectable: entry.customerSelectable,
          automaticEligible: entry.automaticEligible,
          enabled: entry.enabled,
        }),
      ),
      version: record.version,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }

  static refundToDomain(record: PrismaRefundWithRelations): Refund {
    return Refund.reconstitute({
      id: new UniqueId(record.id),
      organizationId: record.organizationId,
      branchId: record.branchId,
      orderId: record.orderId,
      paymentId: record.paymentId,
      paymentAttemptId: record.paymentAttemptId,
      provider: GatewayProviderCode.create(record.provider),
      merchantAccountId: record.merchantAccountId,
      credentialSecretRef: record.credentialSecretRef,
      credentialVersion: record.credentialVersion,
      providerTransactionId: record.providerTransactionId,
      providerRefundReference: record.providerRefundReference,
      sourceType: record.sourceType,
      sourceReferenceId: record.sourceReferenceId,
      amount: PaymentMoney.fromBigIntToman(
        record.amountInToman,
        'refund.amountInToman',
        record.currency,
      ),
      status: record.status,
      idempotencyKey: IdempotencyKey.create(record.idempotencyKey),
      requestFingerprint: record.requestFingerprint,
      reason: record.reason,
      requestedByUserId: record.requestedByUserId,
      approvedByUserId: record.approvedByUserId,
      approvedAt: record.approvedAt,
      approvalNote: record.approvalNote,
      rejectedByUserId: record.rejectedByUserId,
      rejectedAt: record.rejectedAt,
      rejectionReason: record.rejectionReason,
      manualReference: record.manualReference,
      manualResolutionNote: record.manualResolutionNote,
      manualResolvedByUserId: record.manualResolvedByUserId,
      executionAttempts: record.executionAttempts,
      reconcileAttempts: record.reconcileAttempts,
      nextReconcileAt: record.nextReconcileAt,
      failureCode: record.failureCode,
      failureMessage: record.failureMessage,
      requestedAt: record.requestedAt,
      completedAt: record.completedAt,
      updatedAt: record.updatedAt,
      version: record.version,
      statusHistory: record.statusHistory.map((h) =>
        RefundStatusHistoryEntry.create({
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          changedByActorType: h.changedByActorType,
          changedByUserId: h.changedByUserId,
          reason: h.reason,
          occurredAt: h.occurredAt,
        }),
      ),
    });
  }

  static initiationOperationToDomain(
    record: Prisma.PaymentInitiationOperationModel,
  ): PaymentInitiationOperation {
    return PaymentInitiationOperation.reconstitute({
      id: new UniqueId(record.id),
      organizationId: record.organizationId,
      orderId: record.orderId,
      customerId: record.customerId,
      paymentId: record.paymentId,
      idempotencyKey: IdempotencyKey.create(record.idempotencyKey),
      requestFingerprint: record.requestFingerprint,
      fingerprintVersion: record.fingerprintVersion,
      status: record.status,
      finalAttemptId: record.finalAttemptId,
      lastOutcomeCode: record.lastOutcomeCode,
      leaseOwner: record.leaseOwner,
      leaseExpiresAt: record.leaseExpiresAt,
      completedAt: record.completedAt,
      replayExpiresAt: record.replayExpiresAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      version: record.version,
    });
  }
}
