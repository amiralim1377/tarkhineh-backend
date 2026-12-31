import { createHash } from 'node:crypto';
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
  type TransactionContext,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { ORDER_STATUS } from '../../../order/domain/types/order-status.type.js';
import type { PaymentAttempt } from '../../domain/entities/payment-attempt.entity.js';
import type { Payment } from '../../domain/entities/payment.entity.js';
import { Refund } from '../../domain/entities/refund.entity.js';
import { CancelledOrderRefundPolicy } from '../../domain/policies/cancelled-order-refund.policy.js';
import { RefundCapacityPolicy } from '../../domain/policies/refund-capacity.policy.js';
import {
  MAX_UNKNOWN_RECONCILE_ATTEMPTS,
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_INITIATION_STATUS,
  PAYMENT_SETTLEMENT_RECOVERY_STATUS,
  REFUND_SOURCE_TYPE,
  type PaymentActorType,
} from '../../domain/types/payment.types.js';
import { GatewayProviderCode } from '../../domain/value-objects/gateway-provider-code.vo.js';
import { IdempotencyKey } from '../../domain/value-objects/idempotency-key.vo.js';
import { PaymentMoney } from '../../domain/value-objects/payment-money.vo.js';
import { ProviderTransactionRef } from '../../domain/value-objects/provider-transaction-ref.vo.js';
import {
  MerchantAccountNotFoundError,
  PaymentAttemptNotFoundError,
  PaymentCredentialUnavailableError,
  PaymentNotFoundError,
} from '../errors/payment-application.errors.js';
import {
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  type MerchantAccountRepository,
} from '../ports/merchant-and-routing.repository.port.js';
import {
  PAYMENT_GATEWAY_REGISTRY,
  type GatewayVerificationResult,
  type PaymentGatewayRegistry,
} from '../ports/payment-gateway.port.js';
import {
  PAYMENT_SECRET_RESOLVER_PORT,
  type PaymentSecretResolverPort,
} from '../ports/payment-secret-resolver.port.js';
import {
  GATEWAY_HEALTH_REPOSITORY_PORT,
  PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT,
  PAYMENT_CONFIG_PORT,
  PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT,
  type GatewayHealthRepository,
  type PaymentCallbackInboxRepository,
  type PaymentConfigPort,
  type PaymentInitiationOperationRepository,
  type PaymentOrderPort,
  type PaymentOutboxRepository,
  type PaymentSettlementRecoveryRecord,
  type PaymentSettlementRecoveryRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import {
  REFUND_REPOSITORY_PORT,
  type RefundRepository,
} from '../ports/refund.repository.port.js';

const DEFAULT_RECONCILE_BACKOFF_SECONDS = 60;
const TX_RETRY_OPTIONS = {
  retry: { maxAttempts: 3, initialDelayMs: 20, maxDelayMs: 200 },
} as const;

export interface CallbackInboxDeduplicationRef {
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly deduplicationKey: string;
}

@Injectable()
export class PaymentSettlementService {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(GATEWAY_HEALTH_REPOSITORY_PORT)
    private readonly healthRepository: GatewayHealthRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT)
    private readonly callbackInboxRepository: PaymentCallbackInboxRepository,
    @Inject(PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT)
    private readonly initiationOperationRepository: PaymentInitiationOperationRepository,
    @Inject(PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT)
    private readonly settlementRecoveryRepository: PaymentSettlementRecoveryRepository,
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

  /**
   * Executes server-to-server verification or inquiry strictly outside any DB
   * transaction, then persists the verified result, outbox events, Order
   * payment status, and any required cancelled/excess Refund inside an atomic
   * transaction adhering to canonical `orders -> payments -> idem -> attempts -> refunds`
   * lock ordering.
   */
  async verifyOrInquireAttempt(input: {
    readonly attemptId: string;
    readonly mode: 'VERIFY' | 'INQUIRE';
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly callbackParams?: Readonly<Record<string, string>>;
    readonly providerTransactionIdHint?: string | null;
    readonly providerReferenceHint?: string | null;
    readonly callbackInboxRef?: CallbackInboxDeduplicationRef;
  }): Promise<Payment> {
    const initialPayment = await this.paymentRepository.findByAttemptId(
      input.attemptId,
    );
    if (!initialPayment) {
      throw new PaymentAttemptNotFoundError(input.attemptId);
    }

    const initialAttempt = initialPayment.requireAttempt(input.attemptId);
    const pendingRecovery =
      await this.settlementRecoveryRepository.findByAttemptId(input.attemptId);
    if (
      pendingRecovery &&
      pendingRecovery.status ===
        PAYMENT_SETTLEMENT_RECOVERY_STATUS.PENDING_APPLY
    ) {
      // Resume persisted verified evidence deterministically without requiring
      // another provider round-trip first.
      return this.applyPendingRecovery(pendingRecovery, input.callbackInboxRef);
    }

    if (
      initialAttempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED ||
      initialAttempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED
    ) {
      if (input.callbackInboxRef) {
        await this.callbackInboxRepository.markProcessed({
          ...input.callbackInboxRef,
          processedAt: this.clock.now(),
        });
      }
      return initialPayment;
    }

    // Historical verification/inquiry uses the pinned MerchantAccount even if deactivated.
    const account = await this.merchantAccountRepository.findById(
      initialAttempt.merchantAccountId,
    );
    if (!account || account.organizationId !== initialPayment.organizationId) {
      throw new MerchantAccountNotFoundError(initialAttempt.merchantAccountId);
    }

    const credentials = this.secretResolver.resolveCredential(
      initialAttempt.credentialSecretRef ?? account.credentialSecretRef.value,
      {
        organizationId: account.organizationId,
        credentialVersion: initialAttempt.credentialVersion,
      },
    );
    if (!credentials) {
      throw new PaymentCredentialUnavailableError();
    }

    const adapter = this.gatewayRegistry.getAdapter(
      initialAttempt.provider.value,
    );

    // Phase 1: short TX to mark VERIFY_PENDING when callback arrives.
    if (
      input.mode === 'VERIFY' &&
      initialAttempt.status === PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER
    ) {
      await this.transactionRunner.execute(async (tx) => {
        const markNow = this.clock.now();
        const locked = await this.paymentRepository.findByIdForUpdate(
          initialPayment.id,
          tx,
        );
        if (!locked) {
          throw new PaymentNotFoundError(initialPayment.id);
        }
        const current = locked.requireAttempt(input.attemptId);
        if (current.status === PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER) {
          const expectedVersion = locked.version;
          locked.markAttemptVerifyPending({
            attemptId: input.attemptId,
            providerTransactionId: input.providerTransactionIdHint,
            providerReference: input.providerReferenceHint,
            now: markNow,
          });
          await this.paymentRepository.update(locked, expectedVersion, tx);
        }
      }, TX_RETRY_OPTIONS);
    }

    // Phase 2: external provider call strictly outside any DB transaction.
    let result: GatewayVerificationResult;
    try {
      const callInput = {
        attemptId: initialAttempt.id,
        paymentId: initialPayment.id,
        merchantAccountId: account.id,
        environment: account.environment,
        expectedAmountInToman: initialAttempt.amount.amountInToman,
        expectedCurrency: initialAttempt.currency,
        providerTransactionId:
          initialAttempt.providerTransactionId ??
          input.providerTransactionIdHint ??
          null,
        providerReference:
          initialAttempt.providerReference ??
          input.providerReferenceHint ??
          null,
        callbackParams: input.callbackParams,
        credentials,
      };
      result =
        input.mode === 'INQUIRE'
          ? await adapter.inquirePayment(callInput)
          : await adapter.verifyPayment(callInput);
    } catch (error) {
      this.logger.warn('Payment gateway verify/inquire threw an error', {
        event: 'payment.verify_exception',
        paymentId: initialPayment.id,
        attemptId: initialAttempt.id,
        provider: initialAttempt.provider.value,
        merchantAccountId: account.id,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
      result = {
        outcome: 'UNKNOWN',
        reasonCode: 'GATEWAY_COMMUNICATION_ERROR',
        reasonMessage: 'Unable to confirm transaction status with provider.',
      };
    }

    let persisted: Payment;
    if (result.outcome === 'SUCCEEDED') {
      const verifiedEvidence = {
        provider: initialAttempt.provider,
        merchantAccountId: initialAttempt.merchantAccountId,
        amount: PaymentMoney.fromToman(
          result.verifiedAmountInToman,
          result.verifiedCurrency,
        ),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: result.providerTransactionId,
          providerReference: result.providerReference,
        }),
        verifiedAt: result.verifiedAt,
      };

      try {
        persisted = await this.applyVerifiedSettlement({
          paymentId: initialPayment.id,
          orderId: initialPayment.orderId,
          attemptId: initialAttempt.id,
          evidence: verifiedEvidence,
          actorType: input.actorType,
          actorUserId: input.actorUserId ?? null,
          callbackInboxRef: input.callbackInboxRef,
        });
      } catch (persistenceError) {
        // Scope G durable recovery: preserve verified provider evidence and keep inbox retryable.
        const now = this.clock.now();
        await this.recordRecoveryFallbackSafe({
          paymentId: initialPayment.id,
          attemptId: initialAttempt.id,
          orderId: initialPayment.orderId,
          provider: initialAttempt.provider.value,
          merchantAccountId: initialAttempt.merchantAccountId,
          providerTransactionId: result.providerTransactionId,
          providerReference: result.providerReference ?? null,
          verifiedAmountInToman: result.verifiedAmountInToman,
          verifiedCurrency: result.verifiedCurrency,
          verifiedAt: result.verifiedAt,
          actorType: input.actorType,
          actorUserId: input.actorUserId ?? null,
          error: persistenceError,
          callbackInboxRef: input.callbackInboxRef,
          now,
        });
        throw persistenceError;
      }
    } else {
      try {
        persisted = await this.persistNonSuccessOutcome({
          paymentId: initialPayment.id,
          attemptId: initialAttempt.id,
          mode: input.mode,
          result,
          actorType: input.actorType,
          actorUserId: input.actorUserId ?? null,
          callbackInboxRef: input.callbackInboxRef,
        });
      } catch (error) {
        if (input.callbackInboxRef) {
          await this.callbackInboxRepository
            .markRetryableFailure({
              ...input.callbackInboxRef,
              errorCode: error instanceof Error ? error.name : 'TX_ERROR',
              now: this.clock.now(),
            })
            .catch(() => undefined);
        }
        throw error;
      }
    }

    // Phase 4: best-effort health update outside Payment TX.
    await this.recordHealthOutcomeSafe(account.id, result.outcome);

    this.logger.info('Payment verification/inquiry processed', {
      event: 'payment.verification_processed',
      paymentId: persisted.id,
      attemptId: input.attemptId,
      orderId: persisted.orderId,
      organizationId: persisted.organizationId,
      branchId: persisted.branchId,
      provider: account.provider.value,
      merchantAccountId: account.id,
      mode: input.mode,
      normalizedOutcome: result.outcome,
      paymentStatus: persisted.status,
    });

    return persisted;
  }

  /**
   * Executes pure database Phase 3 settlement inside the canonical lock order
   * (`orders -> payments -> payment_initiation_idempotency -> payment_attempts -> refunds -> outbox/inbox`).
   * Safe for bounded retries because aggregates are freshly reloaded per attempt
   * and external provider calls never run inside this transaction.
   */
  async applyVerifiedSettlement(input: {
    readonly paymentId: string;
    readonly orderId: string;
    readonly attemptId: string;
    readonly evidence: {
      readonly provider: GatewayProviderCode;
      readonly merchantAccountId: string;
      readonly amount: PaymentMoney;
      readonly transactionRef: ProviderTransactionRef;
      readonly verifiedAt: Date;
    };
    readonly actorType: PaymentActorType;
    readonly actorUserId: string | null;
    readonly callbackInboxRef?: CallbackInboxDeduplicationRef;
  }): Promise<Payment> {
    return this.transactionRunner.execute(async (tx) => {
      const now = this.clock.now();

      // Rank 1: lock Order first to serialize settlement against Order cancellation and Refund updates.
      const orderSnapshot =
        await this.orderPort.findOrderPaymentSnapshotForUpdate(
          input.orderId,
          tx,
        );

      // Rank 2: lock Payment aggregate (and its owned PaymentAttempts).
      const locked = await this.paymentRepository.findByIdForUpdate(
        input.paymentId,
        tx,
      );
      if (!locked) {
        throw new PaymentNotFoundError(input.paymentId);
      }

      const attempt = locked.requireAttempt(input.attemptId);
      const expectedVersion = locked.version;
      const settlementOutcome = locked.recordAttemptSucceeded({
        attemptId: attempt.id,
        evidence: input.evidence,
        actorType: input.actorType,
        actorUserId: input.actorUserId,
      });

      await this.paymentRepository.update(locked, expectedVersion, tx);

      // Rank 3: resolve linked initiation idempotency operation if still IN_PROGRESS / RECONCILE.
      if (attempt.initiationId) {
        const initiationOp =
          await this.initiationOperationRepository.findByIdForUpdate(
            attempt.initiationId,
            tx,
          );
        if (
          initiationOp &&
          initiationOp.status !== PAYMENT_INITIATION_STATUS.COMPLETED
        ) {
          const expectedOpVersion = initiationOp.version;
          initiationOp.markCompleted({
            finalAttemptId: attempt.id,
            outcomeCode: settlementOutcome.excessSettled
              ? 'EXCESS_SETTLED'
              : 'SUCCEEDED',
            now,
          });
          await this.initiationOperationRepository.update(
            initiationOp,
            expectedOpVersion,
            tx,
          );
        }
      }

      const allEvents = [...locked.pullDomainEvents()];

      if (settlementOutcome.becameSettled) {
        await this.orderPort.recordOrderPaid(
          {
            orderId: locked.orderId,
            paymentId: locked.id,
            settledAt: input.evidence.verifiedAt,
          },
          tx,
        );

        // Finding 1 + Scope A: if the Order is already CANCELLED (late/raced settlement),
        // synchronously create 1 idempotent REQUESTED Refund honoring OrderCancellationCategory & OPEN-05/16.
        if (
          orderSnapshot &&
          orderSnapshot.orderStatus === ORDER_STATUS.CANCELLED
        ) {
          const cancelRefund = await this.createIdempotentCancelledOrderRefund(
            {
              payment: locked,
              winningAttempt: attempt,
              cancellationCategory:
                orderSnapshot.cancellationCategory ?? 'LEGACY_UNCLASSIFIED',
              cancellationReason: orderSnapshot.cancellationReason,
              cancelledByUserId: orderSnapshot.customerId,
              now,
            },
            tx,
          );
          if (cancelRefund) {
            allEvents.push(...cancelRefund.pullDomainEvents());
          }
        }
      }

      // Scope F: second verified settlement on another Attempt creates 1 idempotent EXCESS_PAYMENT Refund
      // pinned directly to the excess Attempt (Bucket 2, preserving ADR-015 approval).
      if (settlementOutcome.excessSettled) {
        const excessRefund = await this.createIdempotentExcessPaymentRefund(
          {
            payment: locked,
            excessAttempt: attempt,
            now,
          },
          tx,
        );
        if (excessRefund) {
          allEvents.push(...excessRefund.pullDomainEvents());
        }
      }

      await this.outboxRepository.enqueue(allEvents, tx);

      if (input.callbackInboxRef) {
        await this.callbackInboxRepository.markProcessed(
          {
            ...input.callbackInboxRef,
            processedAt: now,
          },
          tx,
        );
      }

      await this.settlementRecoveryRepository.markApplied(attempt.id, now, tx);
      return locked;
    }, TX_RETRY_OPTIONS);
  }

  async applyPendingRecovery(
    record: PaymentSettlementRecoveryRecord,
    callbackInboxRef?: CallbackInboxDeduplicationRef,
  ): Promise<Payment> {
    return this.applyVerifiedSettlement({
      paymentId: record.paymentId,
      orderId: record.orderId,
      attemptId: record.attemptId,
      evidence: {
        provider: GatewayProviderCode.create(record.provider),
        merchantAccountId: record.merchantAccountId,
        amount: PaymentMoney.fromToman(
          record.verifiedAmountInToman,
          record.verifiedCurrency,
        ),
        transactionRef: ProviderTransactionRef.create({
          providerTransactionId: record.providerTransactionId,
          providerReference: record.providerReference,
        }),
        verifiedAt: record.verifiedAt,
      },
      actorType: record.actorType,
      actorUserId: record.actorUserId,
      callbackInboxRef,
    });
  }

  private async persistNonSuccessOutcome(input: {
    readonly paymentId: string;
    readonly attemptId: string;
    readonly mode: 'VERIFY' | 'INQUIRE';
    readonly result: Exclude<
      GatewayVerificationResult,
      { readonly outcome: 'SUCCEEDED' }
    >;
    readonly actorType: PaymentActorType;
    readonly actorUserId: string | null;
    readonly callbackInboxRef?: CallbackInboxDeduplicationRef;
  }): Promise<Payment> {
    return this.transactionRunner.execute(async (tx) => {
      // Ranks 2 -> 3 -> 4 -> 6 (never accesses orders here)
      const locked = await this.paymentRepository.findByIdForUpdate(
        input.paymentId,
        tx,
      );
      if (!locked) {
        throw new PaymentNotFoundError(input.paymentId);
      }

      const now = this.clock.now();
      const attempt = locked.requireAttempt(input.attemptId);
      const expectedVersion = locked.version;

      if (
        attempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED ||
        attempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED
      ) {
        this.logger.error(
          'Contradictory non-success provider response after verified settlement',
          {
            event: 'payment.contradictory_outcome_after_success',
            paymentId: locked.id,
            attemptId: attempt.id,
            provider: attempt.provider.value,
            merchantAccountId: attempt.merchantAccountId,
            outcome: input.result.outcome,
          },
        );
        if (input.callbackInboxRef) {
          await this.callbackInboxRepository.markProcessed(
            { ...input.callbackInboxRef, processedAt: now },
            tx,
          );
        }
        return locked;
      }

      if (
        attempt.status === PAYMENT_ATTEMPT_STATUS.CANCELLED ||
        attempt.status === PAYMENT_ATTEMPT_STATUS.EXPIRED ||
        attempt.status === PAYMENT_ATTEMPT_STATUS.FAILED
      ) {
        if (
          input.result.outcome === 'FAILED_DEFINITIVE' &&
          attempt.initiationId
        ) {
          const op = await this.initiationOperationRepository.findByIdForUpdate(
            attempt.initiationId,
            tx,
          );
          if (
            op &&
            op.finalAttemptId === attempt.id &&
            op.status === PAYMENT_INITIATION_STATUS.REQUIRES_RECONCILIATION
          ) {
            const expectedOpVersion = op.version;
            op.markFailed({
              finalAttemptId: attempt.id,
              failureCode: input.result.failureCode,
              now,
            });
            await this.initiationOperationRepository.update(
              op,
              expectedOpVersion,
              tx,
            );
          }
        }

        if (input.callbackInboxRef) {
          if (
            input.result.outcome === 'FAILED_DEFINITIVE' ||
            attempt.status === PAYMENT_ATTEMPT_STATUS.CANCELLED ||
            attempt.status === PAYMENT_ATTEMPT_STATUS.EXPIRED
          ) {
            await this.callbackInboxRepository.markProcessed(
              { ...input.callbackInboxRef, processedAt: now },
              tx,
            );
          } else {
            await this.callbackInboxRepository.markRetryableFailure(
              {
                ...input.callbackInboxRef,
                errorCode:
                  input.result.outcome === 'PENDING'
                    ? 'PROVIDER_PENDING'
                    : input.result.reasonCode,
                now,
              },
              tx,
            );
          }
        }

        this.logger.info(
          'Handled non-success outcome idempotently on closed attempt',
          {
            event: 'payment.closed_attempt_non_success_idempotent',
            paymentId: locked.id,
            attemptId: attempt.id,
            attemptStatus: attempt.status,
            outcome: input.result.outcome,
          },
        );
        return locked;
      }

      if (input.result.outcome === 'FAILED_DEFINITIVE') {
        if (
          attempt.status === PAYMENT_ATTEMPT_STATUS.UNKNOWN &&
          locked.deadline.isExpired(now)
        ) {
          locked.recordAttemptExpiredAfterInquiry({
            attemptId: attempt.id,
            now,
          });
        } else {
          locked.recordAttemptFailed({
            attemptId: attempt.id,
            failureCode: input.result.failureCode,
            failureMessage: input.result.failureMessage,
            actorType: input.actorType,
            actorUserId: input.actorUserId,
            now,
          });
        }
        const events = locked.pullDomainEvents();
        await this.paymentRepository.update(locked, expectedVersion, tx);
        await this.outboxRepository.enqueue(events, tx);

        if (attempt.initiationId) {
          const op = await this.initiationOperationRepository.findByIdForUpdate(
            attempt.initiationId,
            tx,
          );
          if (
            op &&
            op.finalAttemptId === attempt.id &&
            op.status === PAYMENT_INITIATION_STATUS.REQUIRES_RECONCILIATION
          ) {
            const expectedOpVersion = op.version;
            op.markFailed({
              finalAttemptId: attempt.id,
              failureCode: input.result.failureCode,
              now,
            });
            await this.initiationOperationRepository.update(
              op,
              expectedOpVersion,
              tx,
            );
          }
        }

        if (input.callbackInboxRef) {
          await this.callbackInboxRepository.markProcessed(
            { ...input.callbackInboxRef, processedAt: now },
            tx,
          );
        }
        return locked;
      }

      if (input.result.outcome === 'PENDING') {
        if (input.mode === 'INQUIRE') {
          await this.persistUnresolvedAttemptOutcomeInTx({
            locked,
            attemptId: attempt.id,
            initiationId: attempt.initiationId,
            expectedVersion,
            reasonCode: input.result.statusCode ?? 'PROVIDER_STILL_PENDING',
            reasonMessage: 'Provider reports payment is still pending.',
            callbackRetryCode: 'PROVIDER_PENDING',
            actorType: input.actorType,
            actorUserId: input.actorUserId,
            callbackInboxRef: input.callbackInboxRef,
            now,
            tx,
          });
        } else if (input.callbackInboxRef) {
          await this.callbackInboxRepository.markRetryableFailure(
            {
              ...input.callbackInboxRef,
              errorCode: 'PROVIDER_PENDING',
              now,
            },
            tx,
          );
        }
        return locked;
      }

      // UNKNOWN outcome — never treat as definitive failure!
      await this.persistUnresolvedAttemptOutcomeInTx({
        locked,
        attemptId: attempt.id,
        initiationId: attempt.initiationId,
        expectedVersion,
        reasonCode: input.result.reasonCode,
        reasonMessage: input.result.reasonMessage,
        callbackRetryCode: input.result.reasonCode,
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        callbackInboxRef: input.callbackInboxRef,
        now,
        tx,
      });
      return locked;
    }, TX_RETRY_OPTIONS);
  }

  private async persistUnresolvedAttemptOutcomeInTx(input: {
    readonly locked: Payment;
    readonly attemptId: string;
    readonly initiationId: string | null;
    readonly expectedVersion: number;
    readonly reasonCode: string;
    readonly reasonMessage: string;
    readonly callbackRetryCode: string;
    readonly actorType: PaymentActorType;
    readonly actorUserId: string | null;
    readonly callbackInboxRef?: CallbackInboxDeduplicationRef;
    readonly now: Date;
    readonly tx: TransactionContext;
  }): Promise<void> {
    const attempt = input.locked.requireAttempt(input.attemptId);
    const shouldEscalate =
      attempt.isUnknown() &&
      attempt.reconcileAttempts + 1 >= MAX_UNKNOWN_RECONCILE_ATTEMPTS;

    if (shouldEscalate) {
      input.locked.escalateAttemptToManualReview({
        attemptId: attempt.id,
        reasonCode: input.reasonCode,
        reasonMessage: input.reasonMessage,
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        now: input.now,
      });
      this.logger.warn(
        'Payment attempt exhausted bounded UNKNOWN retries; escalated to MANUAL_REVIEW_REQUIRED',
        {
          event: 'payment.attempt_manual_review_escalated',
          paymentId: input.locked.id,
          attemptId: attempt.id,
          reconcileAttempts: attempt.reconcileAttempts,
          escalationReason: attempt.escalationReason,
        },
      );
    } else {
      const nextDelay = Math.min(
        3600,
        DEFAULT_RECONCILE_BACKOFF_SECONDS *
          2 ** Math.min(attempt.reconcileAttempts, 10),
      );
      input.locked.recordAttemptUnknown({
        attemptId: attempt.id,
        reasonCode: input.reasonCode,
        reasonMessage: input.reasonMessage,
        nextReconcileAt: new Date(input.now.getTime() + nextDelay * 1000),
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        now: input.now,
      });
    }

    const events = input.locked.pullDomainEvents();
    await this.paymentRepository.update(
      input.locked,
      input.expectedVersion,
      input.tx,
    );
    await this.outboxRepository.enqueue(events, input.tx);

    if (input.initiationId) {
      const op = await this.initiationOperationRepository.findByIdForUpdate(
        input.initiationId,
        input.tx,
      );
      if (
        op &&
        (op.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS ||
          (shouldEscalate &&
            op.status === PAYMENT_INITIATION_STATUS.REQUIRES_RECONCILIATION))
      ) {
        const expectedOpVersion = op.version;
        op.markRequiresReconciliation({
          finalAttemptId: attempt.id,
          reasonCode: shouldEscalate
            ? 'MANUAL_REVIEW_REQUIRED'
            : input.reasonCode,
          now: input.now,
        });
        await this.initiationOperationRepository.update(
          op,
          expectedOpVersion,
          input.tx,
        );
      }
    }

    if (input.callbackInboxRef) {
      await this.callbackInboxRepository.markRetryableFailure(
        {
          ...input.callbackInboxRef,
          errorCode: input.callbackRetryCode,
          now: input.now,
        },
        input.tx,
      );
    }
  }

  private async createIdempotentCancelledOrderRefund(
    input: {
      readonly payment: Payment;
      readonly winningAttempt: PaymentAttempt;
      readonly cancellationCategory:
        | 'BRANCH_REJECTED'
        | 'CUSTOMER_REQUESTED'
        | 'OPERATIONAL_FAILURE'
        | 'SYSTEM_EXPIRED'
        | 'LEGACY_UNCLASSIFIED';
      readonly cancellationReason: string | null;
      readonly cancelledByUserId: string;
      readonly now: Date;
    },
    tx: TransactionContext,
  ): Promise<Refund | null> {
    if (!input.winningAttempt.providerTransactionId) {
      return null;
    }
    const reservedBigInt =
      await this.refundRepository.sumCapacityReservingAmountForPayment(
        input.payment.id,
        tx,
      );
    const remaining = RefundCapacityPolicy.computeNormalRemainingCapacity({
      payment: input.payment,
      reservedNonExcessBigInt: reservedBigInt,
    });
    if (!remaining.isPositive()) {
      return null;
    }

    const decision = CancelledOrderRefundPolicy.evaluate({
      cancellationCategory: input.cancellationCategory,
      remainingRefundableAmount: remaining,
    });
    if (!decision.shouldCreateRefundRequest) {
      return null;
    }

    const existing = await this.refundRepository.findBySource(
      input.payment.id,
      decision.sourceType,
      input.payment.orderId,
      tx,
    );
    if (existing) {
      return null;
    }

    const keyPrefix =
      decision.sourceType === REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION
        ? 'branch-rejection'
        : 'cancelled-order';
    const idempotencyKey = IdempotencyKey.create(
      `${keyPrefix}:${input.payment.orderId}`,
    );
    const requestFingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          sourceType: decision.sourceType,
          orderId: input.payment.orderId,
          paymentId: input.payment.id,
        }),
      )
      .digest('hex');

    const reasonText = input.cancellationReason
      ? `${input.cancellationReason} (${decision.reasonNote})`
      : decision.reasonNote;

    const refund = Refund.request({
      organizationId: input.payment.organizationId,
      branchId: input.payment.branchId,
      orderId: input.payment.orderId,
      paymentId: input.payment.id,
      paymentAttemptId: input.winningAttempt.id,
      provider: input.winningAttempt.provider,
      merchantAccountId: input.winningAttempt.merchantAccountId,
      credentialSecretRef: input.winningAttempt.credentialSecretRef,
      credentialVersion: input.winningAttempt.credentialVersion,
      providerTransactionId: input.winningAttempt.providerTransactionId,
      sourceType: decision.sourceType,
      sourceReferenceId: input.payment.orderId,
      amount: decision.amount,
      idempotencyKey,
      requestFingerprint,
      reason: reasonText.slice(0, 500),
      requestedByUserId: input.cancelledByUserId,
      requestedByActorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: input.now,
    });

    await this.refundRepository.save(refund, tx);
    return refund;
  }

  private async createIdempotentExcessPaymentRefund(
    input: {
      readonly payment: Payment;
      readonly excessAttempt: PaymentAttempt;
      readonly now: Date;
    },
    tx: TransactionContext,
  ): Promise<Refund | null> {
    if (!input.excessAttempt.providerTransactionId) {
      return null;
    }

    const existing = await this.refundRepository.findBySource(
      input.payment.id,
      REFUND_SOURCE_TYPE.EXCESS_PAYMENT,
      input.excessAttempt.id,
      tx,
    );
    if (existing) {
      return null;
    }

    const reservedExcessBigInt =
      await this.refundRepository.sumCapacityReservingAmountForAttempt(
        input.excessAttempt.id,
        tx,
      );
    const remainingExcess =
      RefundCapacityPolicy.computeExcessAttemptRemainingCapacity({
        attempt: input.excessAttempt,
        reservedExcessBigInt,
      });
    if (!remainingExcess.isPositive()) {
      return null;
    }

    const refund = Refund.request({
      organizationId: input.payment.organizationId,
      branchId: input.payment.branchId,
      orderId: input.payment.orderId,
      paymentId: input.payment.id,
      // Pin strictly to the excess attempt's exact provider, merchant account, and tx ID.
      paymentAttemptId: input.excessAttempt.id,
      provider: input.excessAttempt.provider,
      merchantAccountId: input.excessAttempt.merchantAccountId,
      credentialSecretRef: input.excessAttempt.credentialSecretRef,
      credentialVersion: input.excessAttempt.credentialVersion,
      providerTransactionId: input.excessAttempt.providerTransactionId,
      sourceType: REFUND_SOURCE_TYPE.EXCESS_PAYMENT,
      sourceReferenceId: input.excessAttempt.id,
      amount: remainingExcess,
      idempotencyKey: IdempotencyKey.create(
        `excess-payment:${input.excessAttempt.id}`,
      ),
      requestFingerprint: createHash('sha256')
        .update(
          JSON.stringify({
            sourceType: REFUND_SOURCE_TYPE.EXCESS_PAYMENT,
            paymentId: input.payment.id,
            attemptId: input.excessAttempt.id,
            providerTransactionId: input.excessAttempt.providerTransactionId,
          }),
        )
        .digest('hex'),
      reason:
        'Duplicate/excess verified capture received while Payment was already settled (ADR-015 manager approval required).',
      requestedByUserId: input.payment.customerId,
      requestedByActorType: PAYMENT_ACTOR_TYPE.SYSTEM,
      now: input.now,
    });

    await this.refundRepository.save(refund, tx);
    return refund;
  }

  private async recordRecoveryFallbackSafe(input: {
    readonly paymentId: string;
    readonly attemptId: string;
    readonly orderId: string;
    readonly provider: string;
    readonly merchantAccountId: string;
    readonly providerTransactionId: string;
    readonly providerReference: string | null;
    readonly verifiedAmountInToman: number;
    readonly verifiedCurrency: 'TOMAN';
    readonly verifiedAt: Date;
    readonly actorType: PaymentActorType;
    readonly actorUserId: string | null;
    readonly error: unknown;
    readonly callbackInboxRef?: CallbackInboxDeduplicationRef;
    readonly now: Date;
  }): Promise<void> {
    const errorCode =
      input.error instanceof Error
        ? input.error.name
        : 'SETTLEMENT_PERSIST_ERR';
    const errorMsg =
      input.error instanceof Error
        ? input.error.message.slice(0, 500)
        : 'Unexpected failure persisting verified settlement.';

    try {
      await this.settlementRecoveryRepository.recordPending({
        paymentId: input.paymentId,
        attemptId: input.attemptId,
        orderId: input.orderId,
        provider: input.provider,
        merchantAccountId: input.merchantAccountId,
        providerTransactionId: input.providerTransactionId,
        providerReference: input.providerReference,
        verifiedAmountInToman: input.verifiedAmountInToman,
        verifiedCurrency: input.verifiedCurrency,
        verifiedAt: input.verifiedAt,
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        failureCode: errorCode,
        failureMessage: errorMsg,
        nextRetryAt: new Date(input.now.getTime() + 60_000),
        now: input.now,
      });

      if (input.callbackInboxRef) {
        await this.callbackInboxRepository.markRetryableFailure({
          ...input.callbackInboxRef,
          errorCode,
          now: input.now,
        });
      }

      this.logger.error(
        'Verified provider settlement failed DB persistence; durable recovery queued',
        {
          event: 'payment.settlement_persistence_failed_recovery_recorded',
          paymentId: input.paymentId,
          attemptId: input.attemptId,
          orderId: input.orderId,
          provider: input.provider,
          merchantAccountId: input.merchantAccountId,
          errorCode,
        },
      );
    } catch (recoveryError) {
      this.logger.error(
        'CRITICAL: Failed to persist verified settlement recovery record',
        {
          event: 'payment.settlement_recovery_record_failed',
          paymentId: input.paymentId,
          attemptId: input.attemptId,
          orderId: input.orderId,
          errorType:
            recoveryError instanceof Error
              ? recoveryError.name
              : 'UnknownError',
        },
      );
    }
  }

  async recordHealthOutcomeSafe(
    merchantAccountId: string,
    outcome:
      | 'SUCCEEDED'
      | 'AWAITING_CUSTOMER'
      | 'PENDING'
      | 'FAILED_DEFINITIVE'
      | 'UNKNOWN',
  ): Promise<void> {
    if (outcome === 'PENDING') {
      return;
    }
    const config = this.configPort.getConfig();
    try {
      await this.healthRepository.recordOutcome({
        merchantAccountId,
        outcome:
          outcome === 'SUCCEEDED' || outcome === 'AWAITING_CUSTOMER'
            ? 'SUCCESS'
            : outcome === 'FAILED_DEFINITIVE'
              ? 'DEFINITIVE_FAILURE'
              : 'AMBIGUOUS_FAILURE',
        degradedThreshold: config.healthDegradedThreshold,
        unhealthyThreshold: config.healthUnhealthyThreshold,
        circuitOpenDurationSeconds: config.healthCircuitOpenDurationSeconds,
        now: this.clock.now(),
      });
    } catch (error) {
      this.logger.warn('Failed to update gateway health projection', {
        event: 'payment.health_update_failed',
        merchantAccountId,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      });
    }
  }
}
