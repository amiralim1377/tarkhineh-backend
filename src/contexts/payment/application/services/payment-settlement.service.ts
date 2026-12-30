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
import type { Payment } from '../../domain/entities/payment.entity.js';
import {
  PAYMENT_ATTEMPT_STATUS,
  type PaymentActorType,
} from '../../domain/types/payment.types.js';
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
  PAYMENT_CONFIG_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type GatewayHealthRepository,
  type PaymentConfigPort,
  type PaymentOrderPort,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';

const DEFAULT_RECONCILE_BACKOFF_SECONDS = 60;

@Injectable()
export class PaymentSettlementService {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(GATEWAY_HEALTH_REPOSITORY_PORT)
    private readonly healthRepository: GatewayHealthRepository,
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

  /**
   * Executes server-to-server verification or inquiry strictly outside any DB
   * transaction, then persists the verified result, outbox event, and Order
   * payment status inside a short atomic transaction.
   */
  async verifyOrInquireAttempt(input: {
    readonly attemptId: string;
    readonly mode: 'VERIFY' | 'INQUIRE';
    readonly actorType: PaymentActorType;
    readonly actorUserId?: string | null;
    readonly callbackParams?: Readonly<Record<string, string>>;
    readonly providerTransactionIdHint?: string | null;
    readonly providerReferenceHint?: string | null;
  }): Promise<Payment> {
    const initialPayment = await this.paymentRepository.findByAttemptId(
      input.attemptId,
    );
    if (!initialPayment) {
      throw new PaymentAttemptNotFoundError(input.attemptId);
    }

    const initialAttempt = initialPayment.requireAttempt(input.attemptId);
    if (
      initialAttempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED &&
      initialPayment.isSettled()
    ) {
      return initialPayment;
    }

    const account = await this.merchantAccountRepository.findById(
      initialAttempt.merchantAccountId,
    );
    if (!account) {
      throw new MerchantAccountNotFoundError(initialAttempt.merchantAccountId);
    }

    const credentials = this.secretResolver.resolveCredential(
      account.credentialSecretRef.value,
    );
    if (!credentials) {
      throw new PaymentCredentialUnavailableError();
    }

    const adapter = this.gatewayRegistry.getAdapter(
      initialAttempt.provider.value,
    );

    // Phase 1: short TX to mark VERIFY_PENDING when callback arrives (skip if already terminal/UNKNOWN).
    if (
      input.mode === 'VERIFY' &&
      initialAttempt.status === PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER
    ) {
      const markNow = this.clock.now();
      await this.transactionRunner.execute(async (tx) => {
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
      });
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

    // Phase 3: short atomic TX to persist outcome + outbox + Order paymentStatus sync.
    const persisted = await this.transactionRunner.execute(async (tx) => {
      const locked = await this.paymentRepository.findByIdForUpdate(
        initialPayment.id,
        tx,
      );
      if (!locked) {
        throw new PaymentNotFoundError(initialPayment.id);
      }

      const now = this.clock.now();
      const attempt = locked.requireAttempt(input.attemptId);
      const expectedVersion = locked.version;

      if (result.outcome === 'SUCCEEDED') {
        if (
          attempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED &&
          locked.isSettled()
        ) {
          if (
            attempt.providerTransactionId !== result.providerTransactionId
          ) {
            this.logger.error(
              'Contradictory provider transaction ID received after settlement',
              {
                event: 'payment.contradictory_callback',
                paymentId: locked.id,
                attemptId: attempt.id,
                provider: attempt.provider.value,
                merchantAccountId: attempt.merchantAccountId,
              },
            );
          }
          return locked;
        }

        const settlementOutcome = locked.recordAttemptSucceeded({
          attemptId: attempt.id,
          evidence: {
            provider: attempt.provider,
            merchantAccountId: attempt.merchantAccountId,
            amount: PaymentMoney.fromToman(
              result.verifiedAmountInToman,
              result.verifiedCurrency,
            ),
            transactionRef: ProviderTransactionRef.create({
              providerTransactionId: result.providerTransactionId,
              providerReference: result.providerReference,
            }),
            verifiedAt: result.verifiedAt,
          },
          actorType: input.actorType,
          actorUserId: input.actorUserId,
        });

        const events = locked.pullDomainEvents();
        await this.paymentRepository.update(locked, expectedVersion, tx);

        if (settlementOutcome.becameSettled) {
          await this.outboxRepository.enqueue(events, tx);
          await this.orderPort.recordOrderPaid(
            {
              orderId: locked.orderId,
              paymentId: locked.id,
              settledAt: result.verifiedAt,
            },
            tx,
          );
        }

        return locked;
      }

      // Contradictory failure/pending after SUCCEEDED must NEVER overwrite success.
      if (attempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED) {
        this.logger.error(
          'Contradictory non-success provider response after verified settlement',
          {
            event: 'payment.contradictory_outcome_after_success',
            paymentId: locked.id,
            attemptId: attempt.id,
            provider: attempt.provider.value,
            merchantAccountId: attempt.merchantAccountId,
            outcome: result.outcome,
          },
        );
        return locked;
      }

      if (result.outcome === 'FAILED_DEFINITIVE') {
        if (attempt.status === PAYMENT_ATTEMPT_STATUS.FAILED) {
          return locked;
        }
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
            failureCode: result.failureCode,
            failureMessage: result.failureMessage,
            actorType: input.actorType,
            actorUserId: input.actorUserId,
            now,
          });
        }
        const events = locked.pullDomainEvents();
        await this.paymentRepository.update(locked, expectedVersion, tx);
        await this.outboxRepository.enqueue(events, tx);
        return locked;
      }

      if (result.outcome === 'PENDING') {
        if (input.mode === 'INQUIRE') {
          const nextDelay = Math.min(
            3600,
            DEFAULT_RECONCILE_BACKOFF_SECONDS * 2 ** attempt.reconcileAttempts,
          );
          locked.recordAttemptUnknown({
            attemptId: attempt.id,
            reasonCode: result.statusCode ?? 'PROVIDER_STILL_PENDING',
            reasonMessage: 'Provider reports payment is still pending.',
            nextReconcileAt: new Date(now.getTime() + nextDelay * 1000),
            actorType: input.actorType,
            actorUserId: input.actorUserId,
            now,
          });
          const events = locked.pullDomainEvents();
          await this.paymentRepository.update(locked, expectedVersion, tx);
          await this.outboxRepository.enqueue(events, tx);
        }
        return locked;
      }

      // UNKNOWN outcome — never treat as definitive failure!
      const nextDelay = Math.min(
        3600,
        DEFAULT_RECONCILE_BACKOFF_SECONDS * 2 ** attempt.reconcileAttempts,
      );
      locked.recordAttemptUnknown({
        attemptId: attempt.id,
        reasonCode: result.reasonCode,
        reasonMessage: result.reasonMessage,
        nextReconcileAt: new Date(now.getTime() + nextDelay * 1000),
        actorType: input.actorType,
        actorUserId: input.actorUserId,
        now,
      });
      const events = locked.pullDomainEvents();
      await this.paymentRepository.update(locked, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return locked;
    });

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

  async recordHealthOutcomeSafe(
    merchantAccountId: string,
    outcome: 'SUCCEEDED' | 'AWAITING_CUSTOMER' | 'PENDING' | 'FAILED_DEFINITIVE' | 'UNKNOWN',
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
