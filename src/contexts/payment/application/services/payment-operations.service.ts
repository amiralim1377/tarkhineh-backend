import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Optional } from '@nestjs/common';
import type { Queue } from 'bullmq';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  PAYMENT_EXPIRATION_QUEUE,
  PAYMENT_OUTBOX_QUEUE,
  PAYMENT_RECONCILIATION_QUEUE,
} from '../../infrastructure/jobs/payment-background.jobs.js';
import {
  PaymentAuthorizationDeniedError,
  PaymentNotFoundError,
  PaymentReconciliationRequiredError,
} from '../errors/payment-application.errors.js';
import {
  PAYMENT_OPERATIONS_PORT,
  type PaymentDeliveryBacklogReadModel,
  type PaymentOperationalMetricsReadModel,
  type PaymentOperationsRepository,
  type PaymentQueueMetricsSnapshot,
  type PaymentSettlementRecoveryInspectionItem,
  type PaymentStuckRefundInspectionItem,
} from '../ports/payment-operations.port.js';
import {
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_CONFIG_PORT,
  type PaymentAuthorizationPort,
  type PaymentConfigPort,
} from '../ports/payment-supporting.ports.js';
import { PaymentSettlementService } from './payment-settlement.service.js';

@Injectable()
export class PaymentOperationsService {
  constructor(
    @Inject(PAYMENT_OPERATIONS_PORT)
    private readonly operationsRepository: PaymentOperationsRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_CONFIG_PORT)
    private readonly configPort: PaymentConfigPort,
    private readonly settlementService: PaymentSettlementService,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    @Optional()
    @InjectQueue(PAYMENT_RECONCILIATION_QUEUE)
    private readonly reconciliationQueue?: Queue,
    @Optional()
    @InjectQueue(PAYMENT_EXPIRATION_QUEUE)
    private readonly expirationQueue?: Queue,
    @Optional()
    @InjectQueue(PAYMENT_OUTBOX_QUEUE)
    private readonly outboxQueue?: Queue,
  ) {}

  async getOperationalMetrics(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<PaymentOperationalMetricsReadModel> {
    await this.assertCanRead(input.actorUserId, input.organizationId);
    const now = this.clock.now();
    const config = this.configPort.getConfig();

    const [snapshot, reconCounts, expCounts, outboxCounts] = await Promise.all([
      this.operationsRepository.getOrganizationMetricsSnapshot(
        input.organizationId,
        {
          now,
          staleAttemptGraceSeconds: config.staleAttemptGraceSeconds,
        },
      ),
      this.readQueueCounts(this.reconciliationQueue),
      this.readQueueCounts(this.expirationQueue),
      this.readQueueCounts(this.outboxQueue),
    ]);

    return {
      ...snapshot,
      queues: {
        reconciliation: reconCounts,
        expiration: expCounts,
        outbox: outboxCounts,
      },
      alertThresholds: {
        staleAttemptGraceSeconds: config.staleAttemptGraceSeconds,
        maxUnknownAttemptAgeSeconds: config.staleAttemptGraceSeconds * 10,
        maxRecoveryPendingCountWarning: 1,
        maxDeadOutboxCriticalCount: 1,
        maxFailedQueueJobsCriticalCount: 5,
      },
    };
  }

  async listSettlementRecoveries(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<readonly PaymentSettlementRecoveryInspectionItem[]> {
    await this.assertCanRead(input.actorUserId, input.organizationId);
    return this.operationsRepository.listSettlementRecoveries(
      input.organizationId,
    );
  }

  async listStuckRefunds(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<readonly PaymentStuckRefundInspectionItem[]> {
    await this.assertCanRead(input.actorUserId, input.organizationId);
    return this.operationsRepository.listStuckRefunds(input.organizationId);
  }

  async listDeliveryBacklog(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<PaymentDeliveryBacklogReadModel> {
    await this.assertCanRead(input.actorUserId, input.organizationId);
    return this.operationsRepository.listDeliveryBacklog(input.organizationId);
  }

  async retrySettlementRecovery(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly recoveryId: string;
    readonly reason: string;
  }): Promise<{
    readonly recoveryId: string;
    readonly paymentId: string;
    readonly attemptId: string;
    readonly status: string;
  }> {
    await this.assertCanManage(input.actorUserId, input.organizationId);
    const recovery = await this.operationsRepository.findOrganizationRecoveryById(
      input.organizationId,
      input.recoveryId,
    );
    if (!recovery) {
      throw new PaymentNotFoundError(`recovery:${input.recoveryId}`);
    }
    if (recovery.status === 'APPLIED') {
      return {
        recoveryId: recovery.id,
        paymentId: recovery.paymentId,
        attemptId: recovery.attemptId,
        status: 'APPLIED',
      };
    }

    try {
      await this.settlementService.applyPendingRecovery(recovery);
    } catch {
      throw new PaymentReconciliationRequiredError(recovery.paymentId);
    }

    this.logger.info('Admin retried verified settlement recovery', {
      event: 'payment.admin_recovery_retried',
      organizationId: input.organizationId,
      recoveryId: recovery.id,
      paymentId: recovery.paymentId,
      attemptId: recovery.attemptId,
      actorUserId: input.actorUserId,
      reason: input.reason,
    });

    return {
      recoveryId: recovery.id,
      paymentId: recovery.paymentId,
      attemptId: recovery.attemptId,
      status: 'APPLIED',
    };
  }

  async requeueFailedOutboxEvent(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly outboxId: string;
    readonly reason: string;
  }): Promise<{
    readonly id: string;
    readonly eventType: string;
    readonly status: string;
  }> {
    await this.assertCanManage(input.actorUserId, input.organizationId);
    const updated = await this.operationsRepository.requeueFailedOutboxEvent({
      organizationId: input.organizationId,
      outboxId: input.outboxId,
      now: this.clock.now(),
    });
    if (!updated) {
      throw new PaymentNotFoundError(`outbox:${input.outboxId}`);
    }

    this.logger.info('Admin requeued failed/dead payment outbox event', {
      event: 'payment.admin_outbox_requeued',
      organizationId: input.organizationId,
      outboxEventId: updated.id,
      eventType: updated.eventType,
      actorUserId: input.actorUserId,
      reason: input.reason,
    });

    return updated;
  }

  private async assertCanRead(
    actorUserId: string,
    organizationId: string,
  ): Promise<void> {
    const allowed = await this.authorizationPort.canReadOrganizationPayments(
      actorUserId,
      organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }
  }

  private async assertCanManage(
    actorUserId: string,
    organizationId: string,
  ): Promise<void> {
    const allowed = await this.authorizationPort.canManageOrganizationPayments(
      actorUserId,
      organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }
  }

  private async readQueueCounts(
    queue?: Queue,
  ): Promise<PaymentQueueMetricsSnapshot | null> {
    if (!queue) {
      return null;
    }
    try {
      const counts = await queue.getJobCounts(
        'waiting',
        'active',
        'delayed',
        'failed',
      );
      return {
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        delayed: counts.delayed ?? 0,
        failed: counts.failed ?? 0,
      };
    } catch {
      return null;
    }
  }
}
