import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { PrismaTransactionContext } from '../../../../prisma/transaction/prisma-transaction-context.js';
import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type {
  ClaimedOutboxEvent,
  GatewayHealthRecord,
  GatewayHealthRepository,
  PaymentCallbackInboxRepository,
  PaymentOutboxRepository,
} from '../../application/ports/payment-supporting.ports.js';
import type { PaymentDomainEvent } from '../../domain/events/payment-domain-events.js';
import {
  GATEWAY_HEALTH_STATUS,
  PAYMENT_OUTBOX_STATUS,
  type GatewayHealthStatus,
} from '../../domain/types/payment.types.js';
import { isAnyUniqueConstraintViolation } from './prisma-payment-unique-constraint.util.js';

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
      await this.prisma.$transaction(async (tx) => {
        const existing = await tx.gatewayAccountHealth.findUnique({
          where: { merchantAccountId: input.merchantAccountId },
        });

        let consecutiveFailures = existing?.consecutiveFailures ?? 0;
        let consecutiveSuccesses = existing?.consecutiveSuccesses ?? 0;
        let status: GatewayHealthStatus =
          existing?.status ?? GATEWAY_HEALTH_STATUS.HEALTHY;
        let circuitOpenUntil: Date | null = existing?.circuitOpenUntil ?? null;
        let lastSuccessAt: Date | null = existing?.lastSuccessAt ?? null;
        let lastFailureAt: Date | null = existing?.lastFailureAt ?? null;
        let lastFailureCode: string | null = existing?.lastFailureCode ?? null;

        if (input.outcome === 'SUCCESS') {
          consecutiveFailures = 0;
          consecutiveSuccesses += 1;
          status = GATEWAY_HEALTH_STATUS.HEALTHY;
          circuitOpenUntil = null;
          lastSuccessAt = input.now;
        } else {
          consecutiveSuccesses = 0;
          consecutiveFailures += 1;
          lastFailureAt = input.now;
          lastFailureCode = input.failureCode ?? input.outcome;
          if (consecutiveFailures >= input.unhealthyThreshold) {
            status = GATEWAY_HEALTH_STATUS.UNHEALTHY;
            circuitOpenUntil = new Date(
              input.now.getTime() + input.circuitOpenDurationSeconds * 1000,
            );
          } else if (consecutiveFailures >= input.degradedThreshold) {
            status = GATEWAY_HEALTH_STATUS.DEGRADED;
          }
        }

        await tx.gatewayAccountHealth.upsert({
          where: { merchantAccountId: input.merchantAccountId },
          create: {
            merchantAccountId: input.merchantAccountId,
            status,
            consecutiveFailures,
            consecutiveSuccesses,
            lastFailureAt,
            lastSuccessAt,
            lastFailureCode,
            circuitOpenUntil,
          },
          update: {
            status,
            consecutiveFailures,
            consecutiveSuccesses,
            lastFailureAt,
            lastSuccessAt,
            lastFailureCode,
            circuitOpenUntil,
          },
        });
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}

@Injectable()
export class PrismaPaymentCallbackInboxRepository
  implements PaymentCallbackInboxRepository
{
  constructor(private readonly prisma: PrismaService) {}

  async tryRecord(input: {
    readonly provider: string;
    readonly merchantAccountId: string;
    readonly paymentAttemptId: string | null;
    readonly deduplicationKey: string;
    readonly eventKind: 'CALLBACK' | 'WEBHOOK';
    readonly sanitizedSummary?: string | null;
    readonly now: Date;
  }): Promise<{ readonly isDuplicate: boolean }> {
    try {
      await this.prisma.paymentCallbackInbox.create({
        data: {
          provider: input.provider,
          merchantAccountId: input.merchantAccountId,
          paymentAttemptId: input.paymentAttemptId,
          deduplicationKey: input.deduplicationKey,
          eventKind: input.eventKind,
          sanitizedSummary: input.sanitizedSummary ?? null,
          receivedAt: input.now,
        },
      });
      return { isDuplicate: false };
    } catch (error) {
      if (isAnyUniqueConstraintViolation(error)) {
        return { isDuplicate: true };
      }
      throw normalizePrismaError(error);
    }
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
              ("status" = 'PENDING' AND "nextAttemptAt" <= ${input.now})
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

  async markPublished(id: string, workerId: string, now: Date): Promise<void> {
    try {
      await this.prisma.paymentOutboxEvent.updateMany({
        where: { id, lockedBy: workerId },
        data: {
          status: PAYMENT_OUTBOX_STATUS.PUBLISHED,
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
            : PAYMENT_OUTBOX_STATUS.PENDING,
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
