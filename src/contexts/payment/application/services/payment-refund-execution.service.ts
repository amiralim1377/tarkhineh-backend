import { Inject, Injectable } from '@nestjs/common';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import type { Refund } from '../../domain/entities/refund.entity.js';
import {
  MAX_UNKNOWN_RECONCILE_ATTEMPTS,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_STATUS,
  REFUND_SOURCE_TYPE,
  REFUND_STATUS,
} from '../../domain/types/payment.types.js';
import {
  MerchantAccountNotFoundError,
  PaymentCredentialUnavailableError,
  PaymentNotFoundError,
  RefundNotFoundError,
} from '../errors/payment-application.errors.js';
import {
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  type MerchantAccountRepository,
} from '../ports/merchant-and-routing.repository.port.js';
import {
  PAYMENT_GATEWAY_REGISTRY,
  type GatewayRefundResult,
  type PaymentGatewayRegistry,
} from '../ports/payment-gateway.port.js';
import {
  PAYMENT_SECRET_RESOLVER_PORT,
  type PaymentSecretResolverPort,
} from '../ports/payment-secret-resolver.port.js';
import {
  PAYMENT_CONFIG_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentConfigPort,
  type PaymentOrderPort,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import {
  REFUND_REPOSITORY_PORT,
  type RefundRepository,
} from '../ports/refund.repository.port.js';

const DEFAULT_REFUND_RECONCILE_BACKOFF_SECONDS = 60;
const REFUND_EXEC_TX_RETRY_OPTIONS = {
  retry: {
    maxAttempts: 3,
    initialDelayMs: 20,
    maxDelayMs: 200,
  },
} as const;

@Injectable()
export class PaymentRefundExecutionService {
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_ORDER_PORT)
    private readonly orderPort: PaymentOrderPort,
    @Inject(PAYMENT_GATEWAY_REGISTRY)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(PAYMENT_CONFIG_PORT)
    private readonly configPort: PaymentConfigPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async executeApprovedRefund(refundId: string): Promise<Refund> {
    const initial = await this.refundRepository.findById(refundId);
    if (!initial) {
      throw new RefundNotFoundError(refundId);
    }

    if (
      initial.status === REFUND_STATUS.SUCCEEDED ||
      initial.status === REFUND_STATUS.MANUAL_ACTION_REQUIRED
    ) {
      return initial;
    }

    const payment = await this.paymentRepository.findById(initial.paymentId);
    if (!payment) {
      throw new PaymentNotFoundError(initial.paymentId);
    }

    const account = await this.merchantAccountRepository.findById(
      initial.merchantAccountId,
    );
    if (!account || account.organizationId !== initial.organizationId) {
      throw new MerchantAccountNotFoundError(initial.merchantAccountId);
    }

    const adapter = this.gatewayRegistry.findAdapter(initial.provider.value);
    const targetAttempt = payment.requireAttempt(initial.paymentAttemptId);
    const isPartial = initial.amount.isLessThan(targetAttempt.amount);
    const canExecuteViaProvider =
      adapter !== null &&
      (isPartial
        ? adapter.capabilities.supportsPartialRefund
        : adapter.capabilities.supportsFullRefund);

    if (!canExecuteViaProvider) {
      return this.transactionRunner.execute(async (tx) => {
        const lockedRefund = await this.refundRepository.findByIdForUpdate(
          refundId,
          tx,
        );
        if (!lockedRefund) {
          throw new RefundNotFoundError(refundId);
        }
        if (lockedRefund.status !== REFUND_STATUS.APPROVED) {
          return lockedRefund;
        }
        const expectedVersion = lockedRefund.version;
        lockedRefund.requireManualHandling({
          reason: isPartial
            ? `Provider "${lockedRefund.provider.value}" does not support API partial refunds.`
            : `Provider "${lockedRefund.provider.value}" does not support API full refunds.`,
          actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
          now: this.clock.now(),
        });
        const events = lockedRefund.pullDomainEvents();
        await this.refundRepository.update(lockedRefund, expectedVersion, tx);
        await this.outboxRepository.enqueue(events, tx);
        return lockedRefund;
      }, REFUND_EXEC_TX_RETRY_OPTIONS);
    }

    const credentials = this.secretResolver.resolveCredential(
      initial.credentialSecretRef ??
        targetAttempt.credentialSecretRef ??
        account.credentialSecretRef.value,
      {
        organizationId: account.organizationId,
        credentialVersion: initial.credentialVersion,
      },
    );
    if (!credentials) {
      throw new PaymentCredentialUnavailableError();
    }

    // Phase 1: short TX to claim execution (APPROVED -> PROCESSING).
    const claimed = await this.transactionRunner.execute(async (tx) => {
      const lockedRefund = await this.refundRepository.findByIdForUpdate(
        refundId,
        tx,
      );
      if (!lockedRefund) {
        throw new RefundNotFoundError(refundId);
      }
      if (lockedRefund.status !== REFUND_STATUS.APPROVED) {
        return { claimed: false as const, refund: lockedRefund };
      }
      const expectedVersion = lockedRefund.version;
      const now = this.clock.now();
      const leaseSeconds = this.configPort.getConfig().staleAttemptGraceSeconds;
      lockedRefund.startExecution(now, leaseSeconds);
      await this.refundRepository.update(lockedRefund, expectedVersion, tx);
      return { claimed: true as const, refund: lockedRefund };
    }, REFUND_EXEC_TX_RETRY_OPTIONS);

    if (!claimed.claimed) {
      return claimed.refund;
    }

    // Phase 2: external refund call strictly outside any DB transaction.
    let result: GatewayRefundResult;
    try {
      result = await adapter.refundPayment({
        refundId: claimed.refund.id,
        paymentId: claimed.refund.paymentId,
        paymentAttemptId: claimed.refund.paymentAttemptId,
        merchantAccountId: account.id,
        environment: account.environment,
        originalProviderTransactionId: claimed.refund.providerTransactionId,
        refundAmountInToman: claimed.refund.amount.amountInToman,
        originalAmountInToman: targetAttempt.amount.amountInToman,
        currency: claimed.refund.currency,
        isPartialRefund: isPartial,
        idempotencyKey: claimed.refund.idempotencyKey.value,
        credentials,
      });
    } catch (error) {
      this.logger.warn('Refund provider call threw an exception', {
        event: 'payment.refund_exception',
        refundId: claimed.refund.id,
        paymentId: claimed.refund.paymentId,
        provider: account.provider.value,
        merchantAccountId: account.id,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      result = {
        outcome: 'UNKNOWN',
        reasonCode: 'GATEWAY_COMMUNICATION_ERROR',
        reasonMessage: 'Unable to confirm refund status with provider.',
      };
    }

    return this.persistRefundOutcome({
      refundId,
      result,
      actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
      actorUserId: null,
    });
  }

  /**
   * Escalates a Refund left in PROCESSING past its execution grace lease
   * (e.g. worker crash after Phase 1 commit) to UNKNOWN under `FOR UPDATE` so it
   * is inquired instead of ever re-submitting a duplicate refund payout.
   */
  async recoverStaleProcessingRefund(
    refundId: string,
    staleBefore: Date,
  ): Promise<{ readonly escalated: boolean; readonly refund: Refund }> {
    return this.transactionRunner.execute(async (tx) => {
      const now = this.clock.now();
      const lockedRefund = await this.refundRepository.findByIdForUpdate(
        refundId,
        tx,
      );
      if (!lockedRefund) {
        throw new RefundNotFoundError(refundId);
      }
      if (!lockedRefund.isStaleProcessing(now, staleBefore)) {
        return { escalated: false, refund: lockedRefund };
      }

      const expectedVersion = lockedRefund.version;
      lockedRefund.markUnknown({
        reasonCode: 'STALE_REFUND_PROCESSING',
        reasonMessage:
          'Refund remained in PROCESSING past execution grace window; outcome unknown and queued for provider inquiry.',
        nextReconcileAt: now,
        now,
      });
      const events = lockedRefund.pullDomainEvents();
      await this.refundRepository.update(lockedRefund, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return { escalated: true, refund: lockedRefund };
    }, REFUND_EXEC_TX_RETRY_OPTIONS);
  }

  async reconcileUnknownRefund(
    refundId: string,
    options?: { readonly respectSchedule?: boolean },
  ): Promise<Refund> {
    const config = this.configPort.getConfig();
    const claimed = await this.transactionRunner.execute(async (tx) => {
      const now = this.clock.now();
      const lockedRefund = await this.refundRepository.findByIdForUpdate(
        refundId,
        tx,
      );
      if (!lockedRefund) {
        throw new RefundNotFoundError(refundId);
      }
      if (lockedRefund.status !== REFUND_STATUS.UNKNOWN) {
        return { claimed: false as const, refund: lockedRefund };
      }
      if (
        options?.respectSchedule &&
        lockedRefund.nextReconcileAt &&
        lockedRefund.nextReconcileAt.getTime() > now.getTime()
      ) {
        return { claimed: false as const, refund: lockedRefund };
      }
      const expectedVersion = lockedRefund.version;
      const leaseUntil = new Date(
        now.getTime() + config.staleAttemptGraceSeconds * 1000,
      );
      lockedRefund.claimInquiryLease(leaseUntil, now);
      await this.refundRepository.update(lockedRefund, expectedVersion, tx);
      return { claimed: true as const, refund: lockedRefund };
    }, REFUND_EXEC_TX_RETRY_OPTIONS);

    if (!claimed.claimed) {
      return claimed.refund;
    }

    const initial = claimed.refund;
    const account = await this.merchantAccountRepository.findById(
      initial.merchantAccountId,
    );
    if (!account || account.organizationId !== initial.organizationId) {
      throw new MerchantAccountNotFoundError(initial.merchantAccountId);
    }
    const adapter = this.gatewayRegistry.findAdapter(initial.provider.value);
    const credentials = this.secretResolver.resolveCredential(
      initial.credentialSecretRef ?? account.credentialSecretRef.value,
      {
        organizationId: account.organizationId,
        credentialVersion: initial.credentialVersion,
      },
    );
    if (!adapter || !credentials) {
      return this.persistRefundOutcome({
        refundId,
        result: {
          outcome: 'UNKNOWN',
          reasonCode: 'INQUIRY_UNAVAILABLE',
          reasonMessage:
            'Gateway adapter or credentials unavailable for refund inquiry.',
        },
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        actorUserId: null,
      });
    }
    if (!adapter.capabilities.supportsInquiry) {
      // Never blindly re-submit a refund when outcome is uncertain and provider lacks inquiry.
      return this.persistRefundOutcome({
        refundId,
        result: {
          outcome: 'UNSUPPORTED',
          reason:
            'Provider does not support refund status inquiry; manual verification required before retrying.',
        },
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        actorUserId: null,
      });
    }

    let result: GatewayRefundResult;
    try {
      result = await adapter.inquireRefund({
        refundId: initial.id,
        merchantAccountId: account.id,
        environment: account.environment,
        originalProviderTransactionId: initial.providerTransactionId,
        providerRefundReference: initial.providerRefundReference,
        idempotencyKey: initial.idempotencyKey.value,
        credentials,
      });
    } catch (error) {
      this.logger.warn('Refund inquiry threw an exception', {
        event: 'payment.refund_inquiry_exception',
        refundId: initial.id,
        provider: account.provider.value,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      result = {
        outcome: 'UNKNOWN',
        reasonCode: 'INQUIRY_COMMUNICATION_ERROR',
        reasonMessage: 'Unable to inquire refund status from provider.',
      };
    }

    return this.persistRefundOutcome({
      refundId,
      result,
      actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      actorUserId: null,
    });
  }

  async persistRefundOutcome(input: {
    readonly refundId: string;
    readonly result: GatewayRefundResult;
    readonly actorType: 'PROVIDER' | 'SYSTEM' | 'ORGANIZATION_MANAGER';
    readonly actorUserId: string | null;
  }): Promise<Refund> {
    const initialMeta = await this.refundRepository.findById(input.refundId);
    if (!initialMeta) {
      throw new RefundNotFoundError(input.refundId);
    }

    return this.transactionRunner.execute(async (tx) => {
      // Canonical lock order: orders(1) -> payments(2) -> refunds(5).
      await this.orderPort.findOrderPaymentSnapshotForUpdate(
        initialMeta.orderId,
        tx,
      );
      const lockedPayment = await this.paymentRepository.findByIdForUpdate(
        initialMeta.paymentId,
        tx,
      );
      if (!lockedPayment) {
        throw new PaymentNotFoundError(initialMeta.paymentId);
      }

      const lockedRefund = await this.refundRepository.findByIdForUpdate(
        input.refundId,
        tx,
      );
      if (!lockedRefund) {
        throw new RefundNotFoundError(input.refundId);
      }

      if (lockedRefund.status === REFUND_STATUS.SUCCEEDED) {
        return lockedRefund;
      }

      const now = this.clock.now();
      const expectedRefundVersion = lockedRefund.version;
      const expectedPaymentVersion = lockedPayment.version;

      if (input.result.outcome === 'SUCCEEDED') {
        lockedRefund.markSucceeded({
          providerRefundReference: input.result.providerRefundReference,
          now: input.result.completedAt,
        });
        if (lockedRefund.sourceType === REFUND_SOURCE_TYPE.EXCESS_PAYMENT) {
          lockedPayment.applyExcessRefundCompleted({
            attemptId: lockedRefund.paymentAttemptId,
            refundedDelta: lockedRefund.amount,
            now: input.result.completedAt,
          });
        } else {
          lockedPayment.applyRefundCompleted({
            refundedDelta: lockedRefund.amount,
            actorType: input.actorType,
            actorUserId: input.actorUserId,
            now: input.result.completedAt,
          });
        }

        const refundEvents = lockedRefund.pullDomainEvents();
        const paymentEvents = lockedPayment.pullDomainEvents();
        await this.paymentRepository.update(
          lockedPayment,
          expectedPaymentVersion,
          tx,
        );
        await this.refundRepository.update(
          lockedRefund,
          expectedRefundVersion,
          tx,
        );
        await this.outboxRepository.enqueue(
          [...refundEvents, ...paymentEvents],
          tx,
        );
        if (lockedRefund.sourceType !== REFUND_SOURCE_TYPE.EXCESS_PAYMENT) {
          await this.orderPort.recordOrderRefundStatus(
            {
              orderId: lockedPayment.orderId,
              paymentId: lockedPayment.id,
              status:
                lockedPayment.status === PAYMENT_STATUS.REFUNDED
                  ? 'REFUNDED'
                  : 'PARTIALLY_REFUNDED',
              updatedAt: input.result.completedAt,
            },
            tx,
          );
        }
        return lockedRefund;
      }

      if (input.result.outcome === 'FAILED_DEFINITIVE') {
        lockedRefund.markFailed({
          failureCode: input.result.failureCode,
          failureMessage: input.result.failureMessage,
          actorType: input.actorType,
          actorUserId: input.actorUserId,
          now,
        });
        const events = lockedRefund.pullDomainEvents();
        await this.refundRepository.update(
          lockedRefund,
          expectedRefundVersion,
          tx,
        );
        await this.outboxRepository.enqueue(events, tx);
        return lockedRefund;
      }

      if (input.result.outcome === 'UNSUPPORTED') {
        lockedRefund.requireManualHandling({
          reason: input.result.reason,
          actorType: input.actorType,
          actorUserId: input.actorUserId,
          now,
        });
        const events = lockedRefund.pullDomainEvents();
        await this.refundRepository.update(
          lockedRefund,
          expectedRefundVersion,
          tx,
        );
        await this.outboxRepository.enqueue(events, tx);
        return lockedRefund;
      }

      const reasonCode =
        input.result.outcome === 'PROCESSING'
          ? 'PROVIDER_REFUND_PROCESSING'
          : input.result.reasonCode;
      const reasonMessage =
        input.result.outcome === 'PROCESSING'
          ? 'Provider accepted refund and is still processing.'
          : input.result.reasonMessage;

      if (lockedRefund.status === REFUND_STATUS.MANUAL_ACTION_REQUIRED) {
        // Explicit inquiry on an already-escalated refund keeps manual status cleanly without failing.
        return lockedRefund;
      }

      if (
        lockedRefund.status === REFUND_STATUS.UNKNOWN &&
        lockedRefund.reconcileAttempts + 1 >= MAX_UNKNOWN_RECONCILE_ATTEMPTS
      ) {
        lockedRefund.escalateUnknownToManualHandling({
          reasonCode,
          reasonMessage,
          now,
        });
        this.logger.warn(
          'Refund exhausted bounded UNKNOWN reconciliation retries; escalated to MANUAL_ACTION_REQUIRED',
          {
            event: 'payment.refund_manual_action_escalated',
            refundId: lockedRefund.id,
            reconcileAttempts: lockedRefund.reconcileAttempts,
            reasonCode,
          },
        );
      } else {
        const nextDelay = Math.min(
          3600,
          DEFAULT_REFUND_RECONCILE_BACKOFF_SECONDS *
            2 ** Math.min(lockedRefund.reconcileAttempts, 10),
        );
        lockedRefund.markUnknown({
          reasonCode,
          reasonMessage,
          nextReconcileAt: new Date(now.getTime() + nextDelay * 1000),
          now,
        });
      }
      const events = lockedRefund.pullDomainEvents();
      await this.refundRepository.update(
        lockedRefund,
        expectedRefundVersion,
        tx,
      );
      await this.outboxRepository.enqueue(events, tx);
      return lockedRefund;
    }, REFUND_EXEC_TX_RETRY_OPTIONS);
  }
}
