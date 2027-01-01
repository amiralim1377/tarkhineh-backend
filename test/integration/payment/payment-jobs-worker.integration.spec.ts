import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_OUTBOX_STATUS,
} from '../../../src/contexts/payment/domain/types/payment.types.js';
import { GatewayProviderCode } from '../../../src/contexts/payment/domain/value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../../../src/contexts/payment/domain/value-objects/idempotency-key.vo.js';
import { PaymentMoney } from '../../../src/contexts/payment/domain/value-objects/payment-money.vo.js';
import { Payment } from '../../../src/contexts/payment/domain/entities/payment.entity.js';
import { MerchantAccount } from '../../../src/contexts/payment/domain/entities/merchant-account.entity.js';
import { CredentialSecretRef } from '../../../src/contexts/payment/domain/value-objects/credential-secret-ref.vo.js';
import { PaymentOutboxDispatcherService } from '../../../src/contexts/payment/application/services/payment-outbox-dispatcher.service.js';
import { PrismaMerchantAccountRepository } from '../../../src/contexts/payment/infrastructure/persistence/prisma-merchant-and-routing.repository.js';
import { PrismaPaymentOutboxRepository } from '../../../src/contexts/payment/infrastructure/persistence/prisma-payment-supporting.repositories.js';
import { PrismaPaymentRepository } from '../../../src/contexts/payment/infrastructure/persistence/prisma-payment.repository.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { PrismaTransactionRunner } from '../../../src/prisma/transaction/prisma-transaction-runner.js';
import { UniqueId } from '../../../src/shared/domain/value-objects/unique-id.vo.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();

describe('Payment Multi-Worker & Crash Recovery Reliability (PostgreSQL Integration)', () => {
  const logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  it('Phase 27: prevents duplicate processing across concurrent Outbox workers via SKIP LOCKED and recovers stale PROCESSING leases', async () => {
    const prisma = infrastructure.database.client as unknown as PrismaService;
    const txRunner = new PrismaTransactionRunner(prisma);
    const outboxRepo = new PrismaPaymentOutboxRepository(prisma);
    const paymentRepo = new PrismaPaymentRepository(prisma);
    const accountRepo = new PrismaMerchantAccountRepository(prisma);

    const orgId = randomUUID();
    const branchId = randomUUID();
    const orderId = randomUUID();
    const accountId = randomUUID();
    const now = new Date('2026-12-30T10:00:00.000Z');

    infrastructure.cleanup.add(async () => {
      await prisma.paymentAttempt.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentStatusHistory.deleteMany({
        where: { payment: { organizationId: orgId } },
      });
      await prisma.paymentOutboxEvent.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.payment.deleteMany({ where: { organizationId: orgId } });
      await prisma.merchantAccount.deleteMany({
        where: { organizationId: orgId },
      });
    });

    await accountRepo.save(
      MerchantAccount.create({
        id: new UniqueId(accountId),
        organizationId: orgId,
        provider: GatewayProviderCode.FAKE,
        displayName: 'Worker Reliability Account',
        environment: 'SANDBOX',
        credentialSecretRef: CredentialSecretRef.create(
          `WORKER_REF_${orgId.slice(0, 8).toUpperCase()}`,
        ),
        now,
      }),
    );

    const payment = Payment.create({
      organizationId: orgId,
      branchId,
      orderId,
      customerId: 'cust-w1',
      pricingQuoteId: `q-${orderId}`,
      orderPayableAmount: PaymentMoney.fromPositiveToman(100_000),
      idempotencyKey: IdempotencyKey.create(`w-idem-${orderId}`),
      requestFingerprint: 'fp-w',
      expiresAt: new Date(now.getTime() + 900_000),
      now,
    });
    await paymentRepo.save(payment);

    // Seed 6 due PENDING outbox events belonging to this org + 1 crashed stale PROCESSING lease
    const dueIds: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      dueIds.push(randomUUID());
    }
    const staleId = randomUUID();

    await prisma.paymentOutboxEvent.createMany({
      data: [
        ...dueIds.map((id) => ({
          id,
          eventType: 'payment.worker_test',
          schemaVersion: 1,
          aggregateType: 'Payment',
          aggregateId: payment.id,
          organizationId: orgId,
          branchId,
          orderId,
          paymentId: payment.id,
          payload: { seqId: id, actor: PAYMENT_ACTOR_TYPE.SYSTEM },
          status: PAYMENT_OUTBOX_STATUS.PENDING,
          attempts: 0,
          nextAttemptAt: new Date(now.getTime() - 5_000),
          occurredAt: now,
        })),
        {
          id: staleId,
          eventType: 'payment.worker_crashed_lease',
          schemaVersion: 1,
          aggregateType: 'Payment',
          aggregateId: payment.id,
          organizationId: orgId,
          branchId,
          orderId,
          paymentId: payment.id,
          payload: { stale: true },
          status: PAYMENT_OUTBOX_STATUS.PROCESSING,
          attempts: 1,
          nextAttemptAt: new Date(now.getTime() - 120_000),
          lockedBy: 'dead-worker-pid-999',
          lockedUntil: new Date(now.getTime() - 60_000),
          occurredAt: now,
        },
      ],
    });

    const deliveredIds: string[] = [];
    const createWorker = () =>
      new PaymentOutboxDispatcherService(
        outboxRepo,
        { now: () => now },
        logger,
        {
          deliver: async (event) => {
            if (event.organizationId === orgId) {
              deliveredIds.push(event.id);
            }
            return {
              kind: 'LOCAL_LOG_ACKNOWLEDGED',
              sinkType: 'LOCAL_LOG_V1',
            };
          },
        },
      );

    // Execute two concurrent workers simultaneously
    const [w1Count, w2Count] = await Promise.all([
      createWorker().dispatchDueEvents(),
      createWorker().dispatchDueEvents(),
    ]);

    expect(w1Count + w2Count).toBeGreaterThanOrEqual(7);
    // Every seeded event in this org was processed by AT MOST ONE worker!
    const orgDelivered = deliveredIds.filter(
      (id) => dueIds.includes(id) || id === staleId,
    );
    expect(orgDelivered).toHaveLength(7);
    expect(new Set(orgDelivered).size).toBe(7);

    const rows = await prisma.paymentOutboxEvent.findMany({
      where: { organizationId: orgId },
    });
    expect(rows).toHaveLength(7);
    for (const r of rows) {
      expect(r.status).toBe(PAYMENT_OUTBOX_STATUS.LOCAL_LOG_ACKNOWLEDGED);
      expect(r.publishedAt).toBeNull();
      expect(r.lockedBy).toBeNull();
    }
    expect(txRunner).toBeDefined();
  });
});
