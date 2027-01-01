import { Injectable } from '@nestjs/common';

import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  PaymentDeliveryBacklogReadModel,
  PaymentOperationalMetricsReadModel,
  PaymentOperationsRepository,
  PaymentSettlementRecoveryInspectionItem,
  PaymentStuckRefundInspectionItem,
} from '../../application/ports/payment-operations.port.js';
import type { PaymentSettlementRecoveryRecord } from '../../application/ports/payment-supporting.ports.js';
import {
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_CALLBACK_INBOX_STATUS,
  PAYMENT_OUTBOX_STATUS,
  PAYMENT_STATUS,
  REFUND_STATUS,
} from '../../domain/types/payment.types.js';

@Injectable()
export class PrismaPaymentOperationsRepository implements PaymentOperationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getOrganizationMetricsSnapshot(
    organizationId: string,
    input: { readonly now: Date; readonly staleAttemptGraceSeconds: number },
  ): Promise<
    Omit<PaymentOperationalMetricsReadModel, 'queues' | 'alertThresholds'>
  > {
    try {
      const since24h = new Date(input.now.getTime() - 24 * 3600_000);
      const staleBefore = new Date(
        input.now.getTime() - input.staleAttemptGraceSeconds * 1000,
      );

      const [
        last24hTotal,
        last24hSucceeded,
        last24hFailed,
        activePendingOrProcessing,
        requiresReconciliation,
        initiationPendingStale,
        verifyPendingStale,
        unknownAttempts,
        manualReviewAttempts,
        recoveryPendingCount,
        recoveryManualCount,
        oldestPendingRecovery,
        refundProcessingStale,
        refundUnknown,
        refundManualAction,
        oldestUnresolvedRefund,
        orgAccounts,
        outboxPending,
        outboxRetryableFailure,
        outboxDead,
        outboxLocalAck,
        outboxPublished,
      ] = await Promise.all([
        this.prisma.payment.count({
          where: { organizationId, createdAt: { gte: since24h } },
        }),
        this.prisma.payment.count({
          where: {
            organizationId,
            status: PAYMENT_STATUS.SUCCEEDED,
            createdAt: { gte: since24h },
          },
        }),
        this.prisma.payment.count({
          where: {
            organizationId,
            status: PAYMENT_STATUS.FAILED,
            createdAt: { gte: since24h },
          },
        }),
        this.prisma.payment.count({
          where: {
            organizationId,
            status: {
              in: [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.PROCESSING],
            },
          },
        }),
        this.prisma.payment.count({
          where: {
            organizationId,
            status: PAYMENT_STATUS.REQUIRES_RECONCILIATION,
          },
        }),
        this.prisma.paymentAttempt.count({
          where: {
            payment: { organizationId },
            status: PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
            updatedAt: { lte: staleBefore },
          },
        }),
        this.prisma.paymentAttempt.count({
          where: {
            payment: { organizationId },
            status: PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
            updatedAt: { lte: staleBefore },
          },
        }),
        this.prisma.paymentAttempt.count({
          where: {
            payment: { organizationId },
            status: PAYMENT_ATTEMPT_STATUS.UNKNOWN,
          },
        }),
        this.prisma.paymentAttempt.count({
          where: {
            payment: { organizationId },
            status: PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED,
          },
        }),
        this.prisma.paymentSettlementRecovery.count({
          where: {
            paymentAttempt: { payment: { organizationId } },
            status: 'PENDING_APPLY',
          },
        }),
        this.prisma.paymentSettlementRecovery.count({
          where: {
            paymentAttempt: { payment: { organizationId } },
            status: 'MANUAL_REVIEW_REQUIRED',
          },
        }),
        this.prisma.paymentSettlementRecovery.findFirst({
          where: {
            paymentAttempt: { payment: { organizationId } },
            status: { in: ['PENDING_APPLY', 'MANUAL_REVIEW_REQUIRED'] },
          },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        }),
        this.prisma.refund.count({
          where: {
            organizationId,
            status: REFUND_STATUS.PROCESSING,
            updatedAt: { lte: staleBefore },
          },
        }),
        this.prisma.refund.count({
          where: { organizationId, status: REFUND_STATUS.UNKNOWN },
        }),
        this.prisma.refund.count({
          where: {
            organizationId,
            status: REFUND_STATUS.MANUAL_ACTION_REQUIRED,
          },
        }),
        this.prisma.refund.findFirst({
          where: {
            organizationId,
            status: {
              in: [
                REFUND_STATUS.PROCESSING,
                REFUND_STATUS.UNKNOWN,
                REFUND_STATUS.MANUAL_ACTION_REQUIRED,
              ],
            },
          },
          orderBy: { requestedAt: 'asc' },
          select: { requestedAt: true },
        }),
        this.prisma.merchantAccount.findMany({
          where: { organizationId },
          include: { health: true },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.paymentOutboxEvent.count({
          where: { organizationId, status: PAYMENT_OUTBOX_STATUS.PENDING },
        }),
        this.prisma.paymentOutboxEvent.count({
          where: {
            organizationId,
            status: PAYMENT_OUTBOX_STATUS.RETRYABLE_FAILURE,
          },
        }),
        this.prisma.paymentOutboxEvent.count({
          where: { organizationId, status: PAYMENT_OUTBOX_STATUS.DEAD },
        }),
        this.prisma.paymentOutboxEvent.count({
          where: {
            organizationId,
            status: PAYMENT_OUTBOX_STATUS.LOCAL_LOG_ACKNOWLEDGED,
          },
        }),
        this.prisma.paymentOutboxEvent.count({
          where: { organizationId, status: PAYMENT_OUTBOX_STATUS.PUBLISHED },
        }),
      ]);

      const accountIds = orgAccounts.map((a) => a.id);
      const [cbRetryableFailed, cbDead] =
        accountIds.length > 0
          ? await Promise.all([
              this.prisma.paymentCallbackInbox.count({
                where: {
                  merchantAccountId: { in: accountIds },
                  status: PAYMENT_CALLBACK_INBOX_STATUS.FAILED_RETRYABLE,
                },
              }),
              this.prisma.paymentCallbackInbox.count({
                where: {
                  merchantAccountId: { in: accountIds },
                  status: PAYMENT_CALLBACK_INBOX_STATUS.FAILED_RETRYABLE,
                  attemptCount: { gte: 5 },
                },
              }),
            ])
          : [0, 0];

      return {
        organizationId,
        collectedAt: input.now,
        payments: {
          last24hTotal,
          last24hSucceeded,
          last24hFailed,
          activePendingOrProcessing,
          requiresReconciliation,
        },
        attempts: {
          initiationPendingStale,
          verifyPendingStale,
          unknown: unknownAttempts,
          manualReviewRequired: manualReviewAttempts,
        },
        settlementRecoveries: {
          pendingApply: recoveryPendingCount,
          manualReviewRequired: recoveryManualCount,
          oldestPendingAgeSeconds: oldestPendingRecovery
            ? Math.max(
                0,
                Math.floor(
                  (input.now.getTime() -
                    oldestPendingRecovery.createdAt.getTime()) /
                    1000,
                ),
              )
            : null,
        },
        refunds: {
          processingStale: refundProcessingStale,
          unknown: refundUnknown,
          manualActionRequired: refundManualAction,
          oldestUnresolvedAgeSeconds: oldestUnresolvedRefund
            ? Math.max(
                0,
                Math.floor(
                  (input.now.getTime() -
                    oldestUnresolvedRefund.requestedAt.getTime()) /
                    1000,
                ),
              )
            : null,
        },
        callbacks: {
          retryableFailed: cbRetryableFailed,
          repeatedlyFailing: cbDead,
        },
        outbox: {
          pending: outboxPending,
          retryableFailure: outboxRetryableFailure,
          dead: outboxDead,
          localLogAcknowledged: outboxLocalAck,
          published: outboxPublished,
        },
        gateways: orgAccounts.map((acc) => ({
          merchantAccountId: acc.id,
          provider: acc.provider,
          displayName: acc.displayName,
          environment: acc.environment,
          status: acc.status,
          healthStatus: acc.health?.status ?? 'HEALTHY',
          consecutiveFailures: acc.health?.consecutiveFailures ?? 0,
          consecutiveSuccesses: acc.health?.consecutiveSuccesses ?? 0,
          lastFailureCode: acc.health?.lastFailureCode ?? null,
          circuitOpenUntil: acc.health?.circuitOpenUntil ?? null,
        })),
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async listSettlementRecoveries(
    organizationId: string,
  ): Promise<readonly PaymentSettlementRecoveryInspectionItem[]> {
    try {
      const rows = await this.prisma.paymentSettlementRecovery.findMany({
        where: {
          paymentAttempt: { payment: { organizationId } },
          status: { in: ['PENDING_APPLY', 'MANUAL_REVIEW_REQUIRED'] },
        },
        orderBy: { createdAt: 'asc' },
        take: 100,
      });

      return rows.map((r) => ({
        id: r.id,
        paymentId: r.paymentId,
        attemptId: r.attemptId,
        orderId: r.orderId,
        provider: r.provider,
        merchantAccountId: r.merchantAccountId,
        providerTransactionId: r.providerTransactionId,
        verifiedAmountInToman: Number(r.verifiedAmountInToman),
        status: r.status,
        attempts: r.attempts,
        nextRetryAt: r.nextRetryAt,
        failureCode: r.failureCode,
        updatedAt: r.updatedAt,
      }));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findOrganizationRecoveryById(
    organizationId: string,
    recoveryId: string,
  ): Promise<PaymentSettlementRecoveryRecord | null> {
    try {
      const r = await this.prisma.paymentSettlementRecovery.findFirst({
        where: {
          id: recoveryId,
          paymentAttempt: { payment: { organizationId } },
        },
      });
      if (!r) {
        return null;
      }
      return {
        id: r.id,
        paymentId: r.paymentId,
        attemptId: r.attemptId,
        orderId: r.orderId,
        provider: r.provider,
        merchantAccountId: r.merchantAccountId,
        providerTransactionId: r.providerTransactionId,
        providerReference: r.providerReference,
        verifiedAmountInToman: Number(r.verifiedAmountInToman),
        verifiedCurrency: r.verifiedCurrency,
        verifiedAt: r.verifiedAt,
        actorType: r.actorType,
        actorUserId: r.actorUserId,
        status: r.status,
        attempts: r.attempts,
        nextRetryAt: r.nextRetryAt,
        failureCode: r.failureCode,
        failureMessage: r.failureMessage,
        appliedAt: r.appliedAt,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async listStuckRefunds(
    organizationId: string,
  ): Promise<readonly PaymentStuckRefundInspectionItem[]> {
    try {
      const rows = await this.prisma.refund.findMany({
        where: {
          organizationId,
          status: {
            in: [
              REFUND_STATUS.PROCESSING,
              REFUND_STATUS.UNKNOWN,
              REFUND_STATUS.MANUAL_ACTION_REQUIRED,
            ],
          },
        },
        orderBy: { requestedAt: 'asc' },
        take: 100,
      });

      return rows.map((r) => ({
        id: r.id,
        paymentId: r.paymentId,
        orderId: r.orderId,
        merchantAccountId: r.merchantAccountId,
        provider: r.provider,
        amountInToman: Number(r.amountInToman),
        status: r.status,
        sourceType: r.sourceType,
        reconcileAttempts: r.reconcileAttempts,
        nextReconcileAt: r.nextReconcileAt,
        failureCode: r.failureCode,
        requestedAt: r.requestedAt,
        updatedAt: r.updatedAt,
      }));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async listDeliveryBacklog(
    organizationId: string,
  ): Promise<PaymentDeliveryBacklogReadModel> {
    try {
      const orgAccounts = await this.prisma.merchantAccount.findMany({
        where: { organizationId },
        select: { id: true },
      });
      const accountIds = orgAccounts.map((a) => a.id);

      const [failedCallbacks, failedOutboxEvents] = await Promise.all([
        accountIds.length > 0
          ? this.prisma.paymentCallbackInbox.findMany({
              where: {
                merchantAccountId: { in: accountIds },
                status: PAYMENT_CALLBACK_INBOX_STATUS.FAILED_RETRYABLE,
              },
              orderBy: { updatedAt: 'desc' },
              take: 100,
            })
          : Promise.resolve([]),
        this.prisma.paymentOutboxEvent.findMany({
          where: {
            organizationId,
            status: {
              in: [
                PAYMENT_OUTBOX_STATUS.RETRYABLE_FAILURE,
                PAYMENT_OUTBOX_STATUS.DEAD,
              ],
            },
          },
          orderBy: { updatedAt: 'desc' },
          take: 100,
        }),
      ]);

      return {
        failedCallbacks: failedCallbacks.map((cb) => ({
          id: cb.id,
          provider: cb.provider,
          merchantAccountId: cb.merchantAccountId,
          paymentAttemptId: cb.paymentAttemptId,
          eventKind: cb.eventKind,
          status: cb.status,
          attemptCount: cb.attemptCount,
          lastErrorCode: cb.lastErrorCode,
          updatedAt: cb.updatedAt,
        })),
        failedOutboxEvents: failedOutboxEvents.map((ev) => ({
          id: ev.id,
          eventType: ev.eventType,
          paymentId: ev.paymentId,
          orderId: ev.orderId,
          status: ev.status,
          attempts: ev.attempts,
          deliverySink: ev.deliverySink,
          lastErrorCode: ev.lastErrorCode,
          nextAttemptAt: ev.nextAttemptAt,
          updatedAt: ev.updatedAt,
        })),
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async requeueFailedOutboxEvent(input: {
    readonly organizationId: string;
    readonly outboxId: string;
    readonly now: Date;
  }): Promise<{
    readonly id: string;
    readonly eventType: string;
    readonly status: string;
  } | null> {
    try {
      const existing = await this.prisma.paymentOutboxEvent.findFirst({
        where: {
          id: input.outboxId,
          organizationId: input.organizationId,
        },
        select: { id: true, eventType: true, status: true },
      });
      if (!existing) {
        return null;
      }
      if (
        existing.status === PAYMENT_OUTBOX_STATUS.RETRYABLE_FAILURE ||
        existing.status === PAYMENT_OUTBOX_STATUS.DEAD
      ) {
        await this.prisma.paymentOutboxEvent.updateMany({
          where: {
            id: input.outboxId,
            organizationId: input.organizationId,
          },
          data: {
            status: PAYMENT_OUTBOX_STATUS.PENDING,
            attempts: 0,
            nextAttemptAt: input.now,
            lockedBy: null,
            lockedUntil: null,
            updatedAt: input.now,
          },
        });
        return {
          id: existing.id,
          eventType: existing.eventType,
          status: PAYMENT_OUTBOX_STATUS.PENDING,
        };
      }
      return existing;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
