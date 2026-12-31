import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  DuplicateProviderRefundRefError,
  DuplicateRefundIdempotencyError,
  DuplicateRefundSourceError,
  RefundConcurrencyConflictError,
  type ListRefundsPageInput,
  type RefundRepository,
} from '../../application/ports/refund.repository.port.js';
import type { Refund } from '../../domain/entities/refund.entity.js';
import {
  REFUND_CAPACITY_RESERVING_STATUSES,
  REFUND_SOURCE_TYPE,
  REFUND_STATUS,
  type RefundSourceType,
} from '../../domain/types/payment.types.js';
import {
  PrismaPaymentMapper,
  REFUND_AGGREGATE_INCLUDE,
} from './mappers/prisma-payment.mapper.js';
import { isPaymentUniqueConstraintViolation } from './prisma-payment-unique-constraint.util.js';

type RefundDbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class PrismaRefundRepository implements RefundRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    refundId: string,
    transactionContext?: TransactionContext,
  ): Promise<Refund | null> {
    try {
      const record = await this.getClient(transactionContext).refund.findUnique(
        {
          where: { id: refundId },
          include: REFUND_AGGREGATE_INCLUDE,
        },
      );
      return record ? PrismaPaymentMapper.refundToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdForUpdate(
    refundId: string,
    transactionContext: TransactionContext,
  ): Promise<Refund | null> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "refunds"
        WHERE "id" = ${refundId}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.refund.findUnique({
        where: { id: refundId },
        include: REFUND_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.refundToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<Refund | null> {
    try {
      const record = await this.getClient(transactionContext).refund.findFirst({
        where: { organizationId, idempotencyKey },
        include: REFUND_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.refundToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findBySource(
    paymentId: string,
    sourceType: RefundSourceType,
    sourceReferenceId: string,
    transactionContext?: TransactionContext,
  ): Promise<Refund | null> {
    try {
      const record = await this.getClient(transactionContext).refund.findFirst({
        where: { paymentId, sourceType, sourceReferenceId },
        include: REFUND_AGGREGATE_INCLUDE,
      });
      return record ? PrismaPaymentMapper.refundToDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByPaymentId(
    paymentId: string,
    transactionContext?: TransactionContext,
  ): Promise<readonly Refund[]> {
    try {
      const records = await this.getClient(transactionContext).refund.findMany({
        where: { paymentId },
        orderBy: { requestedAt: 'asc' },
        include: REFUND_AGGREGATE_INCLUDE,
      });
      return records.map((r) => PrismaPaymentMapper.refundToDomain(r));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async sumCapacityReservingAmountForPayment(
    paymentId: string,
    transactionContext: TransactionContext,
    excludeRefundId?: string,
  ): Promise<bigint> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const agg = await tx.refund.aggregate({
        where: {
          paymentId,
          sourceType: { not: REFUND_SOURCE_TYPE.EXCESS_PAYMENT },
          status: { in: [...REFUND_CAPACITY_RESERVING_STATUSES] },
          ...(excludeRefundId ? { id: { not: excludeRefundId } } : {}),
        },
        _sum: { amountInToman: true },
      });
      return agg._sum.amountInToman ?? 0n;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async sumCapacityReservingAmountForAttempt(
    paymentAttemptId: string,
    transactionContext: TransactionContext,
    excludeRefundId?: string,
  ): Promise<bigint> {
    try {
      const tx = this.requireTxClient(transactionContext);
      const agg = await tx.refund.aggregate({
        where: {
          paymentAttemptId,
          sourceType: REFUND_SOURCE_TYPE.EXCESS_PAYMENT,
          status: { in: [...REFUND_CAPACITY_RESERVING_STATUSES] },
          ...(excludeRefundId ? { id: { not: excludeRefundId } } : {}),
        },
        _sum: { amountInToman: true },
      });
      return agg._sum.amountInToman ?? 0n;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findStaleProcessingRefundIds(
    now: Date,
    staleBefore: Date,
    limit: number,
  ): Promise<readonly string[]> {
    try {
      const rows = await this.prisma.refund.findMany({
        where: {
          status: REFUND_STATUS.PROCESSING,
          OR: [
            { nextReconcileAt: { lte: now } },
            { nextReconcileAt: null, updatedAt: { lte: staleBefore } },
          ],
        },
        orderBy: [{ nextReconcileAt: 'asc' }, { updatedAt: 'asc' }],
        take: limit,
        select: { id: true },
      });
      return rows.map((r) => r.id);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findUnknownRefundIdsDueForReconciliation(
    now: Date,
    limit: number,
  ): Promise<readonly string[]> {
    try {
      const rows = await this.prisma.refund.findMany({
        where: {
          status: REFUND_STATUS.UNKNOWN,
          OR: [{ nextReconcileAt: null }, { nextReconcileAt: { lte: now } }],
        },
        orderBy: [{ nextReconcileAt: 'asc' }, { updatedAt: 'asc' }],
        take: limit,
        select: { id: true },
      });
      return rows.map((r) => r.id);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async listPage(input: ListRefundsPageInput): Promise<{
    readonly items: readonly Refund[];
    readonly totalItems: number;
  }> {
    try {
      const where: Prisma.RefundWhereInput = {
        organizationId: input.organizationId,
        ...(input.branchId ? { branchId: input.branchId } : {}),
        ...(input.paymentId ? { paymentId: input.paymentId } : {}),
        ...(input.orderId ? { orderId: input.orderId } : {}),
        ...(input.status ? { status: input.status } : {}),
      };
      const [records, totalItems] = await Promise.all([
        this.prisma.refund.findMany({
          where,
          orderBy: { requestedAt: 'desc' },
          skip: input.offset,
          take: input.limit,
          include: REFUND_AGGREGATE_INCLUDE,
        }),
        this.prisma.refund.count({ where }),
      ]);
      return {
        items: records.map((r) => PrismaPaymentMapper.refundToDomain(r)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(
    refund: Refund,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.runInTransaction(transactionContext, async (tx) => {
        await tx.refund.create({
          data: {
            id: refund.id,
            organizationId: refund.organizationId,
            branchId: refund.branchId,
            orderId: refund.orderId,
            paymentId: refund.paymentId,
            paymentAttemptId: refund.paymentAttemptId,
            provider: refund.provider.value,
            merchantAccountId: refund.merchantAccountId,
            credentialSecretRef: refund.credentialSecretRef,
            credentialVersion: refund.credentialVersion,
            providerTransactionId: refund.providerTransactionId,
            providerRefundReference: refund.providerRefundReference,
            sourceType: refund.sourceType,
            sourceReferenceId: refund.sourceReferenceId,
            currency: refund.currency,
            amountInToman: refund.amount.toBigInt(),
            status: refund.status,
            idempotencyKey: refund.idempotencyKey.value,
            requestFingerprint: refund.requestFingerprint,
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
          },
        });

        if (refund.statusHistory.length > 0) {
          await tx.refundStatusHistory.createMany({
            data: refund.statusHistory.map((h, sequence) => ({
              refundId: refund.id,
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
      throw this.translateUniqueError(error, refund);
    }
  }

  async update(
    refund: Refund,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.runInTransaction(transactionContext, async (tx) => {
        const updated = await tx.refund.updateMany({
          where: { id: refund.id, version: expectedVersion },
          data: {
            providerRefundReference: refund.providerRefundReference,
            status: refund.status,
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
            completedAt: refund.completedAt,
            updatedAt: refund.updatedAt,
            version: expectedVersion + 1,
          },
        });

        if (updated.count === 0) {
          throw new RefundConcurrencyConflictError(refund.id, expectedVersion);
        }

        const historyCount = await tx.refundStatusHistory.count({
          where: { refundId: refund.id },
        });
        const newHistory = refund.statusHistory.slice(historyCount);
        if (newHistory.length > 0) {
          await tx.refundStatusHistory.createMany({
            data: newHistory.map((h, offset) => ({
              refundId: refund.id,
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
      if (error instanceof RefundConcurrencyConflictError) {
        throw error;
      }
      throw this.translateUniqueError(error, refund);
    }
  }

  private translateUniqueError(error: unknown, refund: Refund): unknown {
    if (
      isPaymentUniqueConstraintViolation(error, 'refunds_org_idempotency_key', [
        'organizationId',
        'idempotencyKey',
      ])
    ) {
      return new DuplicateRefundIdempotencyError(
        refund.organizationId,
        refund.idempotencyKey.value,
      );
    }
    if (
      refund.sourceReferenceId &&
      isPaymentUniqueConstraintViolation(error, 'refunds_source_key', [
        'paymentId',
        'sourceType',
        'sourceReferenceId',
      ])
    ) {
      return new DuplicateRefundSourceError(
        refund.paymentId,
        refund.sourceType,
        refund.sourceReferenceId,
      );
    }
    if (
      refund.providerRefundReference &&
      isPaymentUniqueConstraintViolation(error, 'refunds_provider_ref_key', [
        'provider',
        'merchantAccountId',
        'providerRefundReference',
      ])
    ) {
      return new DuplicateProviderRefundRefError(
        refund.provider.value,
        refund.merchantAccountId,
        refund.providerRefundReference,
      );
    }
    return normalizePrismaError(error);
  }

  private getClient(transactionContext?: TransactionContext): RefundDbClient {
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
        'PrismaRefundRepository requires a PrismaTransactionContext.',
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
