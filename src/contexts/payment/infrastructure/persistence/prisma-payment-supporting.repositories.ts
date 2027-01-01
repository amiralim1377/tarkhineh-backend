import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  DuplicateInitiationOperationError,
  InitiationOperationConcurrencyConflictError,
  type ClaimedOutboxEvent,
  type GatewayHealthRecord,
  type GatewayHealthRepository,
  type PaymentCallbackInboxRepository,
  type PaymentInitiationOperationRepository,
  type PaymentOutboxRepository,
  type PaymentSettlementRecoveryRecord,
  type PaymentSettlementRecoveryRepository,
} from '../../application/ports/payment-supporting.ports.js';
import type { PaymentInitiationOperation } from '../../domain/entities/payment-initiation-operation.entity.js';
import type { PaymentDomainEvent } from '../../domain/events/payment-domain-events.js';
import { PaymentMoney } from '../../domain/value-objects/payment-money.vo.js';
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_CALLBACK_INBOX_STATUS,
  PAYMENT_CURRENCY,
  PAYMENT_INITIATION_STATUS,
  PAYMENT_OUTBOX_STATUS,
  PAYMENT_SETTLEMENT_RECOVERY_STATUS,
  type PaymentActorType,
  type PaymentCallbackInboxStatus,
  type PaymentCurrency,
  type PaymentSettlementRecoveryStatus,
} from '../../domain/types/payment.types.js';
import { PrismaPaymentMapper } from './mappers/prisma-payment.mapper.js';
import { isPaymentUniqueConstraintViolation } from './prisma-payment-unique-constraint.util.js';

@Injectable()
export class PrismaGatewayHealthRepository implements GatewayHealthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByMerchantAccountIds(
    merchantAccountIds: readonly string[],
  ): Promise<ReadonlyMap<string, GatewayHealthRecord>> {
    if (merchantAccountIds.length === 0) {
      return new Map();
    }
    try {
      const rows = await this.prisma.gatewayAccountHealth.findMany({
        where: { merchantAccountId: { in: [...merchantAccountIds] } },
      });
      return new Map(
        rows.map((r) => [
          r.merchantAccountId,
          {
            merchantAccountId: r.merchantAccountId,
            status: r.status,
            consecutiveFailures: r.consecutiveFailures,
            consecutiveSuccesses: r.consecutiveSuccesses,
            lastFailureAt: r.lastFailureAt,
            lastSuccessAt: r.lastSuccessAt,
            lastFailureCode: r.lastFailureCode,
            circuitOpenUntil: r.circuitOpenUntil,
          },
        ]),
      );
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async recordOutcome(input: {
    readonly merchantAccountId: string;
    readonly outcome: 'SUCCESS' | 'DEFINITIVE_FAILURE' | 'AMBIGUOUS_FAILURE';
    readonly failureCode?: string | null;
    readonly degradedThreshold: number;
    readonly unhealthyThreshold: number;
    readonly circuitOpenDurationSeconds: number;
    readonly now: Date;
  }): Promise<void> {
    try {
      if (input.outcome === 'SUCCESS') {
        await this.prisma.$executeRaw`
          INSERT INTO "gateway_account_health" (
            "merchantAccountId",
            "status",
            "consecutiveFailures",
            "consecutiveSuccesses",
            "lastFailureAt",
            "lastSuccessAt",
            "lastFailureCode",
            "circuitOpenUntil",
            "updatedAt"
          )
          VALUES (
            ${input.merchantAccountId},
            'HEALTHY'::"GatewayHealthStatus",
            0,
            1,
            NULL,
            ${input.now}::timestamp(3),
            NULL,
            NULL,
            ${input.now}::timestamp(3)
          )
          ON CONFLICT ("merchantAccountId") DO UPDATE SET
            "status" = 'HEALTHY'::"GatewayHealthStatus",
            "consecutiveFailures" = 0,
            "consecutiveSuccesses" = "gateway_account_health"."consecutiveSuccesses" + 1,
            "lastSuccessAt" = ${input.now}::timestamp(3),
            "circuitOpenUntil" = NULL,
            "updatedAt" = ${input.now}::timestamp(3)
        `;
        return;
      }

      const failureCode = input.failureCode ?? input.outcome;
      const circuitOpenUntil = new Date(
        input.now.getTime() + input.circuitOpenDurationSeconds * 1000,
      );
      await this.prisma.$executeRaw`
        INSERT INTO "gateway_account_health" (
          "merchantAccountId",
          "status",
          "consecutiveFailures",
          "consecutiveSuccesses",
          "lastFailureAt",
          "lastSuccessAt",
          "lastFailureCode",
          "circuitOpenUntil",
          "updatedAt"
        )
        VALUES (
          ${input.merchantAccountId},
          CASE
            WHEN 1 >= ${input.unhealthyThreshold}::int THEN 'UNHEALTHY'::"GatewayHealthStatus"
            WHEN 1 >= ${input.degradedThreshold}::int THEN 'DEGRADED'::"GatewayHealthStatus"
            ELSE 'HEALTHY'::"GatewayHealthStatus"
          END,
          1,
          0,
          ${input.now}::timestamp(3),
          NULL,
          ${failureCode},
          CASE
            WHEN 1 >= ${input.unhealthyThreshold}::int THEN ${circuitOpenUntil}::timestamp(3)
            ELSE NULL
          END,
          ${input.now}::timestamp(3)
        )
        ON CONFLICT ("merchantAccountId") DO UPDATE SET
          "status" = CASE
            WHEN "gateway_account_health"."consecutiveFailures" + 1 >= ${input.unhealthyThreshold}::int THEN 'UNHEALTHY'::"GatewayHealthStatus"
            WHEN "gateway_account_health"."consecutiveFailures" + 1 >= ${input.degradedThreshold}::int THEN 'DEGRADED'::"GatewayHealthStatus"
            ELSE "gateway_account_health"."status"
          END,
          "consecutiveFailures" = "gateway_account_health"."consecutiveFailures" + 1,
          "consecutiveSuccesses" = 0,
          "lastFailureAt" = ${input.now}::timestamp(3),
          "lastFailureCode" = ${failureCode},
          "circuitOpenUntil" = CASE
            WHEN "gateway_account_health"."consecutiveFailures" + 1 >= ${input.unhealthyThreshold}::int THEN ${circuitOpenUntil}::timestamp(3)
            ELSE "gateway_account_health"."circuitOpenUntil"
          END,
          "updatedAt" = ${input.now}::timestamp(3)
      `;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}

@Injectable()
export class PrismaPaymentCallbackInboxRepository implements PaymentCallbackInboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  async tryRecord(input: {
    readonly provider: string;
    readonly merchantAccountId: string;
    readonly paymentAttemptId: string | null;
    readonly deduplicationKey: string;
    readonly eventKind: 'CALLBACK' | 'WEBHOOK';
    readonly sanitizedSummary?: string | null;
    readonly now: Date;
  }): Promise<{
    readonly id: string;
    readonly isDuplicate: boolean;
    readonly status: PaymentCallbackInboxStatus;
  }> {
    try {
      const id = randomUUID();
      const rows = await this.prisma.$queryRaw<
        { id: string; status: string; attemptCount: number }[]
      >`
        INSERT INTO "payment_callback_inbox" (
          "id",
          "provider",
          "merchantAccountId",
          "paymentAttemptId",
          "deduplicationKey",
          "eventKind",
          "status",
          "attemptCount",
          "sanitizedSummary",
          "receivedAt",
          "updatedAt"
        )
        VALUES (
          ${id},
          ${input.provider},
          ${input.merchantAccountId},
          ${input.paymentAttemptId},
          ${input.deduplicationKey},
          ${input.eventKind},
          'RECEIVED'::"PaymentCallbackInboxStatus",
          1,
          ${input.sanitizedSummary ?? null},
          ${input.now},
          ${input.now}
        )
        ON CONFLICT ("provider", "merchantAccountId", "deduplicationKey")
        DO UPDATE SET
          "attemptCount" = "payment_callback_inbox"."attemptCount" + 1,
          "paymentAttemptId" = COALESCE("payment_callback_inbox"."paymentAttemptId", EXCLUDED."paymentAttemptId"),
          "updatedAt" = EXCLUDED."updatedAt"
        RETURNING "id", "status"::text AS "status", "attemptCount"
      `;
      const row = rows[0]!;
      return {
        id: row.id,
        isDuplicate: row.attemptCount > 1,
        status: row.status as PaymentCallbackInboxStatus,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markProcessed(
    input: {
      readonly provider: string;
      readonly merchantAccountId: string;
      readonly deduplicationKey: string;
      readonly processedAt: Date;
    },
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const client = transactionContext
        ? this.requireTx(transactionContext)
        : this.prisma;
      await client.paymentCallbackInbox.updateMany({
        where: {
          provider: input.provider,
          merchantAccountId: input.merchantAccountId,
          deduplicationKey: input.deduplicationKey,
        },
        data: {
          status: PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED,
          processedAt: input.processedAt,
          lastErrorCode: null,
          updatedAt: input.processedAt,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markRetryableFailure(
    input: {
      readonly provider: string;
      readonly merchantAccountId: string;
      readonly deduplicationKey: string;
      readonly errorCode: string;
      readonly now: Date;
    },
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const client = transactionContext
        ? this.requireTx(transactionContext)
        : this.prisma;
      await client.paymentCallbackInbox.updateMany({
        where: {
          provider: input.provider,
          merchantAccountId: input.merchantAccountId,
          deduplicationKey: input.deduplicationKey,
          status: { not: PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED },
        },
        data: {
          status: PAYMENT_CALLBACK_INBOX_STATUS.FAILED_RETRYABLE,
          lastErrorCode: input.errorCode.slice(0, 100),
          updatedAt: input.now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private requireTx(
    transactionContext: TransactionContext,
  ): Prisma.TransactionClient {
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError('Expected PrismaTransactionContext.');
    }
    return transactionContext.getClient();
  }
}

@Injectable()
export class PrismaPaymentInitiationOperationRepository implements PaymentInitiationOperationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdempotencyKey(
    organizationId: string,
    idempotencyKey: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentInitiationOperation | null> {
    try {
      const record = await this.getClient(
        transactionContext,
      ).paymentInitiationOperation.findFirst({
        where: { organizationId, idempotencyKey },
      });
      return record
        ? PrismaPaymentMapper.initiationOperationToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdempotencyKeyForUpdate(
    organizationId: string,
    idempotencyKey: string,
    transactionContext: TransactionContext,
  ): Promise<PaymentInitiationOperation | null> {
    try {
      const tx = this.requireTx(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "payment_initiation_idempotency"
        WHERE "organizationId" = ${organizationId}
          AND "idempotencyKey" = ${idempotencyKey}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.paymentInitiationOperation.findUnique({
        where: { id: locked[0]!.id },
      });
      return record
        ? PrismaPaymentMapper.initiationOperationToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByIdForUpdate(
    id: string,
    transactionContext: TransactionContext,
  ): Promise<PaymentInitiationOperation | null> {
    try {
      const tx = this.requireTx(transactionContext);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id"
        FROM "payment_initiation_idempotency"
        WHERE "id" = ${id}
        FOR UPDATE
      `;
      if (locked.length === 0) {
        return null;
      }
      const record = await tx.paymentInitiationOperation.findUnique({
        where: { id },
      });
      return record
        ? PrismaPaymentMapper.initiationOperationToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByAttemptId(
    attemptId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentInitiationOperation | null> {
    try {
      const client = this.getClient(transactionContext);
      const attempt = await client.paymentAttempt.findUnique({
        where: { id: attemptId },
        select: { initiationId: true },
      });
      if (!attempt?.initiationId) {
        return null;
      }
      const record = await client.paymentInitiationOperation.findUnique({
        where: { id: attempt.initiationId },
      });
      return record
        ? PrismaPaymentMapper.initiationOperationToDomain(record)
        : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findStaleInProgressIds(
    staleBefore: Date,
    limit: number,
  ): Promise<readonly string[]> {
    try {
      const rows = await this.prisma.paymentInitiationOperation.findMany({
        where: {
          status: PAYMENT_INITIATION_STATUS.IN_PROGRESS,
          OR: [
            { leaseExpiresAt: { lte: staleBefore } },
            { leaseExpiresAt: null, updatedAt: { lte: staleBefore } },
          ],
        },
        orderBy: { updatedAt: 'asc' },
        take: limit,
        select: { id: true },
      });
      return rows.map((r) => r.id);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async pruneExpiredUnreferenced(
    expiredBefore: Date,
    limit: number,
  ): Promise<number> {
    try {
      const candidates = await this.prisma.paymentInitiationOperation.findMany({
        where: {
          status: { not: PAYMENT_INITIATION_STATUS.IN_PROGRESS },
          replayExpiresAt: { lte: expiredBefore },
          attempts: { none: {} },
        },
        orderBy: { replayExpiresAt: 'asc' },
        take: limit,
        select: { id: true },
      });
      if (candidates.length === 0) {
        return 0;
      }
      const deleted = await this.prisma.paymentInitiationOperation.deleteMany({
        where: {
          id: { in: candidates.map((c) => c.id) },
          status: { not: PAYMENT_INITIATION_STATUS.IN_PROGRESS },
          replayExpiresAt: { lte: expiredBefore },
          attempts: { none: {} },
        },
      });
      return deleted.count;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(
    operation: PaymentInitiationOperation,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      await this.getClient(
        transactionContext,
      ).paymentInitiationOperation.create({
        data: {
          id: operation.id,
          organizationId: operation.organizationId,
          orderId: operation.orderId,
          customerId: operation.customerId,
          paymentId: operation.paymentId,
          idempotencyKey: operation.idempotencyKey.value,
          requestFingerprint: operation.requestFingerprint,
          fingerprintVersion: operation.fingerprintVersion,
          status: operation.status,
          finalAttemptId: operation.finalAttemptId,
          lastOutcomeCode: operation.lastOutcomeCode,
          leaseOwner: operation.leaseOwner,
          leaseExpiresAt: operation.leaseExpiresAt,
          completedAt: operation.completedAt,
          replayExpiresAt: operation.replayExpiresAt,
          createdAt: operation.createdAt,
          updatedAt: operation.updatedAt,
          version: operation.version,
        },
      });
    } catch (error) {
      if (
        isPaymentUniqueConstraintViolation(error, 'payment_init_idem_org_key', [
          'organizationId',
          'idempotencyKey',
        ])
      ) {
        throw new DuplicateInitiationOperationError(
          operation.organizationId,
          operation.idempotencyKey.value,
        );
      }
      throw normalizePrismaError(error);
    }
  }

  async update(
    operation: PaymentInitiationOperation,
    expectedVersion: number,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const updated = await this.getClient(
        transactionContext,
      ).paymentInitiationOperation.updateMany({
        where: { id: operation.id, version: expectedVersion },
        data: {
          status: operation.status,
          finalAttemptId: operation.finalAttemptId,
          lastOutcomeCode: operation.lastOutcomeCode,
          leaseOwner: operation.leaseOwner,
          leaseExpiresAt: operation.leaseExpiresAt,
          completedAt: operation.completedAt,
          updatedAt: operation.updatedAt,
          version: expectedVersion + 1,
        },
      });
      if (updated.count === 0) {
        throw new InitiationOperationConcurrencyConflictError(operation.id);
      }
    } catch (error) {
      if (error instanceof InitiationOperationConcurrencyConflictError) {
        throw error;
      }
      throw normalizePrismaError(error);
    }
  }

  private getClient(
    transactionContext?: TransactionContext,
  ): PrismaService | Prisma.TransactionClient {
    return transactionContext
      ? this.requireTx(transactionContext)
      : this.prisma;
  }

  private requireTx(
    transactionContext: TransactionContext,
  ): Prisma.TransactionClient {
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError('Expected PrismaTransactionContext.');
    }
    return transactionContext.getClient();
  }
}

@Injectable()
export class PrismaPaymentSettlementRecoveryRepository implements PaymentSettlementRecoveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async recordPending(
    input: {
      readonly paymentId: string;
      readonly attemptId: string;
      readonly orderId: string;
      readonly provider: string;
      readonly merchantAccountId: string;
      readonly providerTransactionId: string;
      readonly providerReference: string | null;
      readonly verifiedAmountInToman: number;
      readonly verifiedCurrency: PaymentCurrency;
      readonly verifiedAt: Date;
      readonly actorType: PaymentActorType;
      readonly actorUserId: string | null;
      readonly failureCode?: string | null;
      readonly failureMessage?: string | null;
      readonly nextRetryAt: Date;
      readonly now: Date;
    },
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const client = transactionContext
        ? this.requireTx(transactionContext)
        : this.prisma;
      const id = randomUUID();
      await client.$executeRaw`
        INSERT INTO "payment_settlement_recoveries" (
          "id",
          "paymentId",
          "attemptId",
          "orderId",
          "provider",
          "merchantAccountId",
          "providerTransactionId",
          "providerReference",
          "verifiedAmountInToman",
          "verifiedCurrency",
          "verifiedAt",
          "actorType",
          "actorUserId",
          "status",
          "attempts",
          "nextRetryAt",
          "failureCode",
          "failureMessage",
          "createdAt",
          "updatedAt"
        )
        VALUES (
          ${id},
          ${input.paymentId},
          ${input.attemptId},
          ${input.orderId},
          ${input.provider},
          ${input.merchantAccountId},
          ${input.providerTransactionId},
          ${input.providerReference},
          ${BigInt(input.verifiedAmountInToman)},
          ${input.verifiedCurrency}::"PaymentCurrency",
          ${input.verifiedAt},
          ${input.actorType}::"PaymentActorType",
          ${input.actorUserId},
          'PENDING_APPLY'::"PaymentSettlementRecoveryStatus",
          1,
          ${input.nextRetryAt},
          ${input.failureCode ? input.failureCode.slice(0, 100) : null},
          ${input.failureMessage ? input.failureMessage.slice(0, 500) : null},
          ${input.now},
          ${input.now}
        )
        ON CONFLICT ("attemptId")
        DO UPDATE SET
          "attempts" = "payment_settlement_recoveries"."attempts" + 1,
          "nextRetryAt" = EXCLUDED."nextRetryAt",
          "failureCode" = EXCLUDED."failureCode",
          "failureMessage" = EXCLUDED."failureMessage",
          "updatedAt" = EXCLUDED."updatedAt"
        WHERE "payment_settlement_recoveries"."status" <> 'APPLIED'::"PaymentSettlementRecoveryStatus"
      `;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findDuePending(
    now: Date,
    limit: number,
  ): Promise<readonly PaymentSettlementRecoveryRecord[]> {
    try {
      const rows = await this.prisma.paymentSettlementRecovery.findMany({
        where: {
          status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY,
          nextRetryAt: { lte: now },
        },
        orderBy: [{ nextRetryAt: 'asc' }, { createdAt: 'asc' }],
        take: limit,
      });
      return rows.map((row) => this.toRecord(row));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findByAttemptId(
    attemptId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentSettlementRecoveryRecord | null> {
    try {
      const client = transactionContext
        ? this.requireTx(transactionContext)
        : this.prisma;
      const row = await client.paymentSettlementRecovery.findUnique({
        where: { attemptId },
      });
      return row ? this.toRecord(row) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findUnresolvedByPaymentId(
    paymentId: string,
    transactionContext?: TransactionContext,
  ): Promise<PaymentSettlementRecoveryRecord | null> {
    try {
      if (transactionContext) {
        const tx = this.requireTx(transactionContext);
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id"
          FROM "payment_settlement_recoveries"
          WHERE "paymentId" = ${paymentId}
            AND "status" IN (
              'PENDING_APPLY'::"PaymentSettlementRecoveryStatus",
              'MANUAL_REVIEW_REQUIRED'::"PaymentSettlementRecoveryStatus"
            )
          ORDER BY "createdAt" ASC
          LIMIT 1
          FOR UPDATE
        `;
        if (locked.length === 0) {
          return null;
        }
        const row = await tx.paymentSettlementRecovery.findUnique({
          where: { id: locked[0]!.id },
        });
        return row ? this.toRecord(row) : null;
      }

      const row = await this.prisma.paymentSettlementRecovery.findFirst({
        where: {
          paymentId,
          status: {
            in: [
              PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY,
              PAYMENT_SETTLEMENT_RECOVERY_STATUS.MANUAL_REVIEW_REQUIRED,
            ],
          },
        },
        orderBy: { createdAt: 'asc' },
      });
      return row ? this.toRecord(row) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markApplied(
    attemptId: string,
    appliedAt: Date,
    transactionContext?: TransactionContext,
  ): Promise<void> {
    try {
      const client = transactionContext
        ? this.requireTx(transactionContext)
        : this.prisma;
      await client.paymentSettlementRecovery.updateMany({
        where: { attemptId },
        data: {
          status: PAYMENT_SETTLEMENT_RECOVERY_STATUS.APPLIED,
          appliedAt,
          updatedAt: appliedAt,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markFailedRetry(input: {
    readonly attemptId: string;
    readonly failureCode: string;
    readonly failureMessage?: string | null;
    readonly nextRetryAt: Date;
    readonly maxAttempts: number;
    readonly now: Date;
  }): Promise<void> {
    try {
      const current = await this.prisma.paymentSettlementRecovery.findUnique({
        where: { attemptId: input.attemptId },
        select: { attempts: true, status: true },
      });
      if (
        !current ||
        current.status === PAYMENT_SETTLEMENT_RECOVERY_STATUS.APPLIED
      ) {
        return;
      }
      const nextAttempts = current.attempts + 1;
      const nextStatus =
        nextAttempts >= input.maxAttempts
          ? PAYMENT_SETTLEMENT_RECOVERY_STATUS.MANUAL_REVIEW_REQUIRED
          : PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY;

      await this.prisma.paymentSettlementRecovery.update({
        where: { attemptId: input.attemptId },
        data: {
          attempts: nextAttempts,
          status: nextStatus,
          failureCode: input.failureCode.slice(0, 100),
          failureMessage: input.failureMessage?.slice(0, 500) ?? null,
          nextRetryAt: input.nextRetryAt,
          updatedAt: input.now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private toRecord(
    row: Prisma.PaymentSettlementRecoveryModel,
  ): PaymentSettlementRecoveryRecord {
    return {
      id: row.id,
      paymentId: row.paymentId,
      attemptId: row.attemptId,
      orderId: row.orderId,
      provider: row.provider,
      merchantAccountId: row.merchantAccountId,
      providerTransactionId: row.providerTransactionId,
      providerReference: row.providerReference,
      verifiedAmountInToman: PaymentMoney.fromBigIntToman(
        row.verifiedAmountInToman,
        'verifiedAmountInToman',
        row.verifiedCurrency ?? PAYMENT_CURRENCY.TOMAN,
      ).amountInToman,
      verifiedCurrency: row.verifiedCurrency ?? PAYMENT_CURRENCY.TOMAN,
      verifiedAt: row.verifiedAt,
      actorType: (row.actorType ??
        PAYMENT_ACTOR_TYPE.SYSTEM) as PaymentActorType,
      actorUserId: row.actorUserId,
      status: row.status as PaymentSettlementRecoveryStatus,
      attempts: row.attempts,
      nextRetryAt: row.nextRetryAt,
      failureCode: row.failureCode,
      failureMessage: row.failureMessage,
      appliedAt: row.appliedAt,
    };
  }

  private requireTx(
    transactionContext: TransactionContext,
  ): Prisma.TransactionClient {
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError('Expected PrismaTransactionContext.');
    }
    return transactionContext.getClient();
  }
}

@Injectable()
export class PrismaPaymentOutboxRepository implements PaymentOutboxRepository {
  constructor(private readonly prisma: PrismaService) {}

  async enqueue(
    events: readonly PaymentDomainEvent[],
    transactionContext: TransactionContext,
  ): Promise<void> {
    if (events.length === 0) {
      return;
    }
    if (!(transactionContext instanceof PrismaTransactionContext)) {
      throw new TypeError('Expected PrismaTransactionContext.');
    }
    const tx = transactionContext.getClient();

    try {
      await tx.paymentOutboxEvent.createMany({
        data: events.map((event) => ({
          id: randomUUID(),
          eventType: event.eventType,
          schemaVersion: event.schemaVersion,
          aggregateType: event.aggregateType,
          aggregateId: event.aggregateId,
          organizationId: event.organizationId,
          branchId: event.branchId,
          orderId: event.orderId,
          paymentId: event.paymentId,
          payload: JSON.parse(JSON.stringify(event)) as Prisma.InputJsonValue,
          status: PAYMENT_OUTBOX_STATUS.PENDING,
          attempts: 0,
          nextAttemptAt: event.occurredAt,
          occurredAt: event.occurredAt,
        })),
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async claimDueBatch(input: {
    readonly workerId: string;
    readonly leaseDurationMs: number;
    readonly batchSize: number;
    readonly now: Date;
  }): Promise<readonly ClaimedOutboxEvent[]> {
    const lockedUntil = new Date(input.now.getTime() + input.leaseDurationMs);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<
          {
            id: string;
            eventType: string;
            schemaVersion: number;
            aggregateType: string;
            aggregateId: string;
            organizationId: string;
            branchId: string;
            orderId: string;
            paymentId: string;
            payload: unknown;
            attempts: number;
            occurredAt: Date;
          }[]
        >`
          WITH due AS (
            SELECT "id"
            FROM "payment_outbox_events"
            WHERE (
              ("status" IN ('PENDING', 'RETRYABLE_FAILURE') AND "nextAttemptAt" <= ${input.now})
              OR ("status" = 'PROCESSING' AND "lockedUntil" IS NOT NULL AND "lockedUntil" <= ${input.now})
            )
            ORDER BY "nextAttemptAt" ASC, "createdAt" ASC
            LIMIT ${input.batchSize}
            FOR UPDATE SKIP LOCKED
          )
          UPDATE "payment_outbox_events" e
          SET "status" = 'PROCESSING',
              "lockedBy" = ${input.workerId},
              "lockedUntil" = ${lockedUntil},
              "attempts" = e."attempts" + 1,
              "updatedAt" = ${input.now}
          FROM due
          WHERE e."id" = due."id"
          RETURNING e."id", e."eventType", e."schemaVersion", e."aggregateType",
                    e."aggregateId", e."organizationId", e."branchId", e."orderId",
                    e."paymentId", e."payload", e."attempts", e."occurredAt"
        `;

        return rows.map((row) => ({
          id: row.id,
          eventType: row.eventType,
          schemaVersion: row.schemaVersion,
          aggregateType: row.aggregateType,
          aggregateId: row.aggregateId,
          organizationId: row.organizationId,
          branchId: row.branchId,
          orderId: row.orderId,
          paymentId: row.paymentId,
          payload:
            typeof row.payload === 'object' && row.payload !== null
              ? (row.payload as Record<string, unknown>)
              : {},
          attempts: row.attempts,
          occurredAt: row.occurredAt,
        }));
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markLocalLogAcknowledged(
    id: string,
    workerId: string,
    sinkType: string,
    now: Date,
  ): Promise<void> {
    try {
      await this.prisma.paymentOutboxEvent.updateMany({
        where: { id, lockedBy: workerId },
        data: {
          status: PAYMENT_OUTBOX_STATUS.LOCAL_LOG_ACKNOWLEDGED,
          deliverySink: sinkType.slice(0, 64),
          publishedAt: null,
          lockedBy: null,
          lockedUntil: null,
          updatedAt: now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markPublished(
    id: string,
    workerId: string,
    now: Date,
    sinkType = 'EXTERNAL_BUS',
  ): Promise<void> {
    try {
      await this.prisma.paymentOutboxEvent.updateMany({
        where: { id, lockedBy: workerId },
        data: {
          status: PAYMENT_OUTBOX_STATUS.PUBLISHED,
          deliverySink: sinkType.slice(0, 64),
          publishedAt: now,
          lockedBy: null,
          lockedUntil: null,
          updatedAt: now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markFailed(input: {
    readonly id: string;
    readonly workerId: string;
    readonly errorCode: string;
    readonly nextAttemptAt: Date;
    readonly maxAttempts: number;
    readonly now: Date;
  }): Promise<void> {
    try {
      const existing = await this.prisma.paymentOutboxEvent.findUnique({
        where: { id: input.id },
        select: { attempts: true },
      });
      const exhausted = (existing?.attempts ?? 0) >= input.maxAttempts;
      await this.prisma.paymentOutboxEvent.updateMany({
        where: { id: input.id, lockedBy: input.workerId },
        data: {
          status: exhausted
            ? PAYMENT_OUTBOX_STATUS.DEAD
            : PAYMENT_OUTBOX_STATUS.RETRYABLE_FAILURE,
          lastErrorCode: input.errorCode.slice(0, 100),
          nextAttemptAt: input.nextAttemptAt,
          lockedBy: null,
          lockedUntil: null,
          updatedAt: input.now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
