import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  DuplicateActivePaymentAttemptError,
  DuplicateActivePaymentOrderError,
  DuplicatePaymentIdempotencyError,
  DuplicateProviderTransactionError,
  DuplicateSucceededPaymentAttemptError,
  PaymentConcurrencyConflictError,
  type ListPaymentsPageInput,
  type PaymentRepository,
} from '../../application/ports/payment.repository.port.js';
import type { Payment } from '../../domain/entities/payment.entity.js';
import {
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
} from '../../domain/types/payment.types.js';
import {
  PAYMENT_AGGREGATE_INCLUDE,
  PrismaPaymentMapper,
} from './mappers/prisma-payment.mapper.js';
import { isPaymentUniqueConstraintViolation } from './prisma-payment-unique-constraint.util.js';

type PaymentDbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class PrismaPaymentRepository implements PaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    paymentId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const record = await this.getClient(
        transactionContext,
      ).payment.findUnique({
        where: { id: paymentId },
        include: PAYMENT_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdForUpdate(
    paymentId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "payments"
        WHERE "id" = ${paymentId}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.payment.findUnique({
        where: { id: paymentId },
        include: PAYMENT_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByOrderId(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const record = await this.getClient(transactionContext).payment.findFirst(
        {
          where: { orderId },
          orderBy: { createdAt: 'desc' },
          include: PAYMENT_AGGREGATE_INCLUDE,
        },
      );
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByOrderIdForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "payments"
        WHERE "orderId" = ${orderId}
        ORDER BY "createdAt" DESC
        LIMIT 1
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.payment.findUnique({
        where: { id: locked[0]!.id },
        include: PAYMENT_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findActiveByOrderId(
    orderId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const record = await this.getClient(transactionContext).payment.findFirst(
        {
          where: {
            orderId,
            status: {
              notIn: [
                PAYMENT_STATUS.FAILED,
                PAYMENT_STATUS.CANCELLED,
                PAYMENT_STATUS.EXPIRED,
              ],
            },
          },
          include: PAYMENT_AGGREGATE_INCLUDE,
        },
      );
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findLatestSettledByOrderIdForUpdate(
    orderId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "payments"
        WHERE "orderId" = ${orderId}
          AND "status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')
        ORDER BY "succeededAt" DESC NULLS LAST, "createdAt" DESC
        LIMIT 1
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.payment.findUnique({
        where: { id: locked[0]!.id },
        include: PAYMENT_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByAttemptId(
    attemptId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const attempt = await this.getClient(
        transactionContext,
      ).paymentAttempt.findUnique({
        where: { id: attemptId },
        select: { paymentId: true },
      });
      if (!attempt) {
        return null;
      }
      return this.findById(attempt.paymentId, transactionContext);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdForAttemptUpdate(
    attemptId: string,
    transactionContext: TransactionContext,
  ): Promise<Payment | null> {
    const tx = this.requireTxClient(transactionContext);
    const attempt = await tx.paymentAttempt.findUnique({
      where: { id: attemptId },
      select: { paymentId: true },
    });
    if (!attempt) {
      return null;
    }
    return this.findByIdForUpdate(attempt.paymentId, transactionContext);
  }

  async findByProviderTransaction(
    provider: string,
    merchantAccountId: string,
    providerTransactionId: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const attempt = await this.getClient(
        transactionContext,
      ).paymentAttempt.findFirst({
        where: { provider, merchantAccountId, providerTransactionId },
        select: { paymentId: true },
      });
      if (!attempt) {
        return null;
      }
      return this.findById(attempt.paymentId, transactionContext);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<Payment | null> {
    try {
      const record = await this.getClient(transactionContext).payment.findFirst(
        {
          where: { organizationId, idempotencyKey },
          include: PAYMENT_AGGREGATE_INCLUDE,
        },
      );
      return record ? PrismaPaymentMapper.paymentToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findUnknownAttemptCandidates(
    now: Date,
    limit: number,
  ): Promise<
    readonly { readonly paymentId: string; readonly attemptId: string }[]
  > {
    try {
      const rows = await this.prisma.paymentAttempt.findMany({
        where: {
          status: PAYMENT_ATTEMPT_STATUS.UNKNOWN,
          OR: [{ nextReconcileAt: null }, { nextReconcileAt: { lte: now } }],
        },
        orderBy: [
          { nextReconcileAt: 'asc' },
          { updatedAt: 'asc' },
          { id: 'asc' },
        ],
        take: limit,
        select: { id: true, paymentId: true },
      });
      return rows.map((row) => ({
        paymentId: row.paymentId,
        attemptId: row.id,
      }));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  /**
   * Selects stale in-flight attempts strictly by financial-risk priority:
   * 1) VERIFY_PENDING (verification interrupted after customer return/callback)
   * 2) INITIATION_PENDING (Phase 2 gateway initiation interrupted after Phase 1)
   * 3) Expired AWAITING_CUSTOMER only after Payment deadline + grace (`awaitingCustomerExpiresBefore`)
   * Bound total returned rows strictly to `limit` so abandoned checkouts can never starve Tier 1/2 crash recovery.
   */
  async findStaleInFlightAttemptCandidates(
    staleBefore: Date,
    limit: number,
    awaitingCustomerExpiresBefore?: Date,
  ): Promise<
    readonly { readonly paymentId: string; readonly attemptId: string }[]
  > {
    try {
      if (limit <= 0) {
        return [];
      }
      const candidates: { paymentId: string; attemptId: string }[] = [];

      const pushRows = (
        rows: readonly { readonly id: string; readonly paymentId: string }[],
      ) => {
        for (const row of rows) {
          candidates.push({ paymentId: row.paymentId, attemptId: row.id });
        }
      };

      const verifyPendingRows = await this.prisma.paymentAttempt.findMany({
        where: {
          status: PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
          updatedAt: { lte: staleBefore },
        },
        orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
        take: limit,
        select: { id: true, paymentId: true },
      });
      pushRows(verifyPendingRows);

      let remaining = limit - candidates.length;
      if (remaining > 0) {
        const initiationPendingRows = await this.prisma.paymentAttempt.findMany(
          {
            where: {
              status: PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
              updatedAt: { lte: staleBefore },
            },
            orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
            take: remaining,
            select: { id: true, paymentId: true },
          },
        );
        pushRows(initiationPendingRows);
        remaining = limit - candidates.length;
      }

      if (remaining > 0) {
        const expiresCutoff = awaitingCustomerExpiresBefore ?? staleBefore;
        const awaitingRows = await this.prisma.paymentAttempt.findMany({
          where: {
            status: PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
            updatedAt: { lte: staleBefore },
            payment: {
              expiresAt: { lte: expiresCutoff },
            },
          },
          orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
          take: remaining,
          select: { id: true, paymentId: true },
        });
        pushRows(awaitingRows);
      }

      return candidates;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findExpiredPendingPaymentIds(
    now: Date,
    limit: number,
  ): Promise<readonly string[]> {
    try {
      const rows = await this.prisma.payment.findMany({
        where: {
          status: {
            in: [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.PROCESSING],
          },
          expiresAt: { lte: now },
          attempts: {
            none: {
              status: {
                in: [
                  PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING,
                  PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER,
                  PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING,
                  PAYMENT_ATTEMPT_STATUS.UNKNOWN,
                ],
              },
            },
          },
        },
        orderBy: { expiresAt: 'asc' },
        take: limit,
        select: { id: true },
      });
      return rows.map((row) => row.id);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async listPage(input: ListPaymentsPageInput): Promise<{
    readonly items: readonly Payment[];
    readonly totalItems: number;
  }> {
    try {
      const where: Prisma.PaymentWhereInput = {
        organizationId: input.organizationId,
        ...(input.branchId ? { branchId: input.branchId } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.orderId ? { orderId: input.orderId } : {}),
      };
      const [records, totalItems] = await Promise.all([
        this.prisma.payment.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: input.offset,
          take: input.limit,
          include: PAYMENT_AGGREGATE_INCLUDE,
        }),
        this.prisma.payment.count({ where }),
      ]);
      return {
        items: records.map((r) => PrismaPaymentMapper.paymentToDomain(r)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(
    payment: Payment,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.runInTransaction(transactionContext, async (tx) => {
        await tx.payment.create({
          data: {
            id: payment.id,
            organizationId: payment.organizationId,
            branchId: payment.branchId,
            orderId: payment.orderId,
            customerId: payment.customerId,
            pricingQuoteId: payment.pricingQuoteId,
            currency: payment.currency,
            orderPayableAmountInToman: payment.orderPayableAmount.toBigInt(),
            gatewayFeeAmountInToman: payment.gatewayFeeAmount.toBigInt(),
            payableAmountInToman: payment.payableAmount.toBigInt(),
            refundedAmountInToman: payment.refundedAmount.toBigInt(),
            status: payment.status,
            idempotencyKey: payment.idempotencyKey?.value ?? null,
            requestFingerprint: payment.requestFingerprint,
            expiresAt: payment.expiresAt,
            succeededAt: payment.succeededAt,
            succeededAttemptId: payment.succeededAttemptId,
            lateSettlement: payment.lateSettlement,
            createdAt: payment.createdAt,
            updatedAt: payment.updatedAt,
            version: payment.version,
          },
        });

        if (payment.attempts.length > 0) {
          await tx.paymentAttempt.createMany({
            data: payment.attempts.map((a) => ({
              id: a.id,
              paymentId: a.paymentId,
              initiationId: a.initiationId,
              merchantAccountId: a.merchantAccountId,
              provider: a.provider.value,
              credentialSecretRef: a.credentialSecretRef,
              credentialVersion: a.credentialVersion,
              attemptNumber: a.attemptNumber,
              status: a.status,
              currency: a.currency,
              amountInToman: a.amount.toBigInt(),
              refundedAmountInToman: a.refundedAmount.toBigInt(),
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
            })),
          });
        }

        if (payment.statusHistory.length > 0) {
          await tx.paymentStatusHistory.createMany({
            data: payment.statusHistory.map((h, sequence) => ({
              paymentId: payment.id,
              sequence,
              fromStatus: h.fromStatus,
              toStatus: h.toStatus,
              changedByActorType: h.changedByActorType,
              changedByUserId: h.changedByUserId,
              reason: h.reason,
              occurredAt: h.occurredAt,
            })),
          });
        }
      });
    } catch (error) {
      throw this.translateUniqueError(error, payment);
    }
  }

  async update(
    payment: Payment,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.runInTransaction(transactionContext, async (tx) => {
        const updated = await tx.payment.updateMany({
          where: { id: payment.id, version: expectedVersion },
          data: {
            refundedAmountInToman: payment.refundedAmount.toBigInt(),
            status: payment.status,
            expiresAt: payment.expiresAt,
            succeededAt: payment.succeededAt,
            succeededAttemptId: payment.succeededAttemptId,
            lateSettlement: payment.lateSettlement,
            updatedAt: payment.updatedAt,
            version: expectedVersion + 1,
          },
        });

        if (updated.count === 0) {
          throw new PaymentConcurrencyConflictError(
            payment.id,
            expectedVersion,
          );
        }

        const existingAttempts = await tx.paymentAttempt.findMany({
          where: { paymentId: payment.id },
          select: { id: true },
        });
        const existingIds = new Set(existingAttempts.map((row) => row.id));

        for (const a of payment.attempts) {
          if (!existingIds.has(a.id)) {
            await tx.paymentAttempt.create({
              data: {
                id: a.id,
                paymentId: a.paymentId,
                initiationId: a.initiationId,
                merchantAccountId: a.merchantAccountId,
                provider: a.provider.value,
                credentialSecretRef: a.credentialSecretRef,
                credentialVersion: a.credentialVersion,
                attemptNumber: a.attemptNumber,
                status: a.status,
                currency: a.currency,
                amountInToman: a.amount.toBigInt(),
                refundedAmountInToman: a.refundedAmount.toBigInt(),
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
              },
            });
          } else {
            await tx.paymentAttempt.update({
              where: { id: a.id },
              data: {
                status: a.status,
                refundedAmountInToman: a.refundedAmount.toBigInt(),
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
                updatedAt: a.updatedAt,
                version: { increment: 1 },
              },
            });
          }
        }

        const historyCount = await tx.paymentStatusHistory.count({
          where: { paymentId: payment.id },
        });
        const newHistory = payment.statusHistory.slice(historyCount);
        if (newHistory.length > 0) {
          await tx.paymentStatusHistory.createMany({
            data: newHistory.map((h, offset) => ({
              paymentId: payment.id,
              sequence: historyCount + offset,
              fromStatus: h.fromStatus,
              toStatus: h.toStatus,
              changedByActorType: h.changedByActorType,
              changedByUserId: h.changedByUserId,
              reason: h.reason,
              occurredAt: h.occurredAt,
            })),
          });
        }
      });
    } catch (error) {
      if (error instanceof PaymentConcurrencyConflictError) {
        throw error;
      }
      throw this.translateUniqueError(error, payment);
    }
  }

  private translateUniqueError(error: unknown, payment: Payment): unknown {
    if (
      payment.idempotencyKey &&
      isPaymentUniqueConstraintViolation(
        error,
        'payments_org_idempotency_key',
        ['organizationId', 'idempotencyKey'],
      )
    ) {
      return new DuplicatePaymentIdempotencyError(
        payment.organizationId,
        payment.idempotencyKey.value,
      );
    }
    if (
      isPaymentUniqueConstraintViolation(error, 'payments_order_key', [
        'orderId',
      ]) ||
      isPaymentUniqueConstraintViolation(error, 'payments_active_order_key', [
        'orderId',
      ])
    ) {
      return new DuplicateActivePaymentOrderError(payment.orderId);
    }
    if (
      isPaymentUniqueConstraintViolation(
        error,
        'payment_attempts_active_payment_key',
        ['paymentId'],
      )
    ) {
      return new DuplicateActivePaymentAttemptError(payment.id);
    }
    if (
      isPaymentUniqueConstraintViolation(
        error,
        'payment_attempts_succeeded_payment_key',
        ['paymentId'],
      )
    ) {
      return new DuplicateSucceededPaymentAttemptError(payment.id);
    }
    if (
      isPaymentUniqueConstraintViolation(
        error,
        'payment_attempts_provider_tx_key',
        ['provider', 'merchantAccountId', 'providerTransactionId'],
      )
    ) {
      return new DuplicateProviderTransactionError('', '', '');
    }
    return normalizePrismaError(error);
  }

  private getClient(transactionContext?: TransactionContext): PaymentDbClient {
    if (!transactionContext) {
      return this.prisma;
    }
    return this.requireTxClient(transactionContext);
  }

  private requireTxClient(
    transactionContext: TransactionContext,
  ): Prisma.TransactionClient {
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError(
        'PrismaPaymentRepository requires a PrismaTransactionContext.',
      );
    }
    return transactionContext.getClient();
  }

  private async runInTransaction<T>(
    transactionContext: TransactionContext | undefined,
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (transactionContext) {
      return operation(this.requireTxClient(transactionContext));
    }
    return this.prisma.$transaction(operation);
  }
}
