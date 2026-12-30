import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import {
  SECURE_TOKEN_FACTORY,
  type SecureTokenFactory,
} from '../../../../shared/application/ports/secure-token-factory.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { Payment } from '../../domain/entities/payment.entity.js';
import {
  PaymentAlreadySettledError,
  PaymentAttemptBlockedError,
  RoutingNoEligibleGatewayError,
} from '../../domain/errors/payment-domain.errors.js';
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
} from '../../domain/types/payment.types.js';
import { IdempotencyKey } from '../../domain/value-objects/idempotency-key.vo.js';
import { PaymentMoney } from '../../domain/value-objects/payment-money.vo.js';
import {
  PaymentAttemptNotFoundError,
  PaymentAuthorizationDeniedError,
  PaymentCallbackInvalidError,
  PaymentCredentialUnavailableError,
  PaymentIdempotencyConflictError,
  PaymentNotFoundError,
  PaymentOrderNotEligibleError,
  PaymentOrderNotFoundError,
  PaymentReconciliationRequiredError,
} from '../errors/payment-application.errors.js';
import { PaymentReadModelMapper } from '../mappers/payment-read-model.mapper.js';
import {
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  type MerchantAccountRepository,
} from '../ports/merchant-and-routing.repository.port.js';
import {
  PAYMENT_GATEWAY_REGISTRY,
  type GatewayInitiationResult,
  type PaymentGatewayRegistry,
} from '../ports/payment-gateway.port.js';
import {
  PAYMENT_SECRET_RESOLVER_PORT,
  type PaymentSecretResolverPort,
} from '../ports/payment-secret-resolver.port.js';
import {
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT,
  PAYMENT_CONFIG_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentAuthorizationPort,
  type PaymentCallbackInboxRepository,
  type PaymentConfigPort,
  type PaymentOrderPort,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  DuplicateActivePaymentAttemptError,
  DuplicateActivePaymentOrderError,
  DuplicatePaymentIdempotencyError,
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import type { PaymentReadModel } from '../read-models/payment.read-models.js';
import { PaymentRoutingService } from '../services/payment-routing.service.js';
import { PaymentSettlementService } from '../services/payment-settlement.service.js';

const DEFAULT_RECONCILE_BACKOFF_SECONDS = 60;

export class InitiatePaymentCommand {
  constructor(
    readonly input: {
      readonly customerId: string;
      readonly orderId: string;
      readonly idempotencyKey: string;
      readonly selectedMerchantAccountId?: string | null;
      readonly allowAutomaticFallback?: boolean;
    },
  ) {}
}

@CommandHandler(InitiatePaymentCommand)
export class InitiatePaymentHandler
  implements ICommandHandler<InitiatePaymentCommand, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_ORDER_PORT)
    private readonly orderPort: PaymentOrderPort,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_GATEWAY_REGISTRY)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(PAYMENT_CONFIG_PORT)
    private readonly configPort: PaymentConfigPort,
    @Inject(SECURE_TOKEN_FACTORY)
    private readonly tokenFactory: SecureTokenFactory,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
    private readonly routingService: PaymentRoutingService,
    private readonly settlementService: PaymentSettlementService,
  ) {}

  async execute(command: InitiatePaymentCommand): Promise<PaymentReadModel> {
    const idempotencyKey = IdempotencyKey.create(command.input.idempotencyKey);
    const selectedAccountId =
      command.input.selectedMerchantAccountId?.trim() || null;
    const customerId = command.input.customerId.trim();
    const orderId = command.input.orderId.trim();

    const orderSnapshot = await this.orderPort.findOrderPaymentSnapshot(orderId);
    if (!orderSnapshot) {
      throw new PaymentOrderNotFoundError(orderId);
    }
    if (orderSnapshot.customerId !== customerId) {
      throw new PaymentAuthorizationDeniedError(
        'Customer does not own this order.',
      );
    }

    const requestFingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          orderId,
          customerId,
          selectedMerchantAccountId: selectedAccountId,
        }),
      )
      .digest('hex');

    // Replay check for identical idempotency key.
    const byIdempotency = await this.paymentRepository.findByIdempotencyKey(
      orderSnapshot.organizationId,
      idempotencyKey.value,
    );
    if (byIdempotency) {
      if (byIdempotency.requestFingerprint !== requestFingerprint) {
        throw new PaymentIdempotencyConflictError(idempotencyKey.value);
      }
      return PaymentReadModelMapper.toPaymentReadModel(byIdempotency);
    }

    const existingActive =
      await this.paymentRepository.findActiveByOrderId(orderId);
    if (existingActive) {
      if (existingActive.isSettled()) {
        throw new PaymentAlreadySettledError(existingActive.id);
      }
      if (existingActive.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
        throw new PaymentReconciliationRequiredError(existingActive.id);
      }
      const blocking = existingActive.findActiveOrUnknownAttempt();
      if (blocking) {
        throw new PaymentAttemptBlockedError(existingActive.id, blocking.status);
      }
      // Verify quote/amount immutability on reused PENDING Payment.
      if (
        existingActive.pricingQuoteId !== orderSnapshot.pricingQuoteId ||
        existingActive.orderPayableAmount.amountInToman !==
          orderSnapshot.orderPayableAmountInToman
      ) {
        throw new PaymentOrderNotEligibleError(
          orderId,
          'Order pricing quote changed since payment obligation was created.',
        );
      }
    } else if (!orderSnapshot.paymentEligible) {
      throw new PaymentOrderNotEligibleError(
        orderId,
        `Order status "${orderSnapshot.orderStatus}" / paymentStatus "${orderSnapshot.paymentStatus}" cannot accept online payment.`,
      );
    }

    const effectiveRouting = await this.routingService.resolveEffectiveRouting({
      organizationId: orderSnapshot.organizationId,
      branchId: orderSnapshot.branchId,
      currency: orderSnapshot.currency,
    });

    const isAutomaticMode = selectedAccountId === null;
    const allowFallback =
      isAutomaticMode && (command.input.allowAutomaticFallback ?? true);
    const maxAttempts = allowFallback
      ? Math.max(1, effectiveRouting.eligibleCandidates.length)
      : 1;
    const triedAccountIds: string[] = [];

    const config = this.configPort.getConfig();
    let currentPaymentId = existingActive?.id ?? null;

    for (let tryIndex = 0; tryIndex < maxAttempts; tryIndex += 1) {
      const selected = this.routingService.selectCandidate({
        effective: effectiveRouting,
        selectedMerchantAccountId: selectedAccountId,
        excludeMerchantAccountIds: triedAccountIds,
        isFallbackAttempt: tryIndex > 0,
      });

      const credentials = this.secretResolver.resolveCredential(
        selected.candidate.account.credentialSecretRef.value,
      );
      if (!credentials) {
        if (allowFallback) {
          triedAccountIds.push(selected.candidate.account.id);
          continue;
        }
        throw new PaymentCredentialUnavailableError();
      }

      const issuedCallbackToken = this.tokenFactory.create({ byteLength: 32 });
      const now = this.clock.now();

      // Phase 1: short atomic TX to create/reuse Payment + create Attempt (INITIATION_PENDING).
      let createdAttemptInfo: {
        readonly payment: Payment;
        readonly attemptId: string;
      };
      try {
        createdAttemptInfo = await this.transactionRunner.execute(async (tx) => {
          let payment: Payment;
          let isNewPayment = false;

          if (currentPaymentId) {
            const locked = await this.paymentRepository.findByIdForUpdate(
              currentPaymentId,
              tx,
            );
            if (!locked) {
              throw new PaymentNotFoundError(currentPaymentId);
            }
            payment = locked;
          } else {
            const existingInsideTx =
              await this.paymentRepository.findActiveByOrderId(orderId, tx);
            if (existingInsideTx) {
              const locked = await this.paymentRepository.findByIdForUpdate(
                existingInsideTx.id,
                tx,
              );
              if (!locked) {
                throw new PaymentNotFoundError(existingInsideTx.id);
              }
              payment = locked;
            } else {
              isNewPayment = true;
              payment = Payment.create({
                organizationId: orderSnapshot.organizationId,
                branchId: orderSnapshot.branchId,
                orderId: orderSnapshot.orderId,
                customerId: orderSnapshot.customerId,
                pricingQuoteId: orderSnapshot.pricingQuoteId,
                orderPayableAmount: PaymentMoney.fromPositiveToman(
                  orderSnapshot.orderPayableAmountInToman,
                  orderSnapshot.currency,
                ),
                gatewayFeeAmount: PaymentMoney.fromToman(
                  orderSnapshot.gatewayFeeAmountInToman,
                  orderSnapshot.currency,
                ),
                idempotencyKey,
                requestFingerprint,
                expiresAt: new Date(
                  now.getTime() + config.defaultTimeoutSeconds * 1000,
                ),
                now,
              });
            }
          }

          if (payment.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
            throw new PaymentReconciliationRequiredError(payment.id);
          }

          const expectedVersion = payment.version;
          const attempt = payment.startAttempt({
            merchantAccountId: selected.candidate.account.id,
            provider: selected.candidate.account.provider,
            routingDecisionMode: selected.decisionMode,
            callbackTokenHash: issuedCallbackToken.tokenHash,
            now,
          });
          payment.markAttemptInitiationPending(attempt.id, now);

          const events = payment.pullDomainEvents();
          if (isNewPayment) {
            await this.paymentRepository.save(payment, tx);
          } else {
            await this.paymentRepository.update(payment, expectedVersion, tx);
          }
          await this.outboxRepository.enqueue(events, tx);

          return { payment, attemptId: attempt.id };
        });
      } catch (error) {
        if (
          error instanceof DuplicatePaymentIdempotencyError ||
          error instanceof DuplicateActivePaymentOrderError ||
          error instanceof DuplicateActivePaymentAttemptError
        ) {
          const winnerByKey = await this.paymentRepository.findByIdempotencyKey(
            orderSnapshot.organizationId,
            idempotencyKey.value,
          );
          if (winnerByKey) {
            if (winnerByKey.requestFingerprint !== requestFingerprint) {
              throw new PaymentIdempotencyConflictError(idempotencyKey.value);
            }
            return PaymentReadModelMapper.toPaymentReadModel(winnerByKey);
          }

          const winnerByOrder =
            await this.paymentRepository.findActiveByOrderId(orderId);
          if (winnerByOrder) {
            if (winnerByOrder.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
              throw new PaymentReconciliationRequiredError(winnerByOrder.id);
            }
            const blocking = winnerByOrder.findActiveOrUnknownAttempt();
            if (blocking) {
              throw new PaymentAttemptBlockedError(
                winnerByOrder.id,
                blocking.status,
              );
            }
          }
        }
        throw error;
      }

      currentPaymentId = createdAttemptInfo.payment.id;
      const attemptId = createdAttemptInfo.attemptId;
      const account = selected.candidate.account;
      const adapter = this.gatewayRegistry.getAdapter(account.provider.value);
      triedAccountIds.push(account.id);

      // Phase 2: external gateway initiation call strictly outside DB transaction.
      let initResult: GatewayInitiationResult;
      try {
        initResult = await adapter.initiatePayment({
          attemptId,
          paymentId: currentPaymentId,
          orderId: orderSnapshot.orderId,
          organizationId: orderSnapshot.organizationId,
          branchId: orderSnapshot.branchId,
          merchantAccountId: account.id,
          environment: account.environment,
          amountInToman: createdAttemptInfo.payment.payableAmount.amountInToman,
          currency: createdAttemptInfo.payment.currency,
          callbackUrl: this.configPort.buildCallbackUrl(
            account.provider.value,
            attemptId,
          ),
          callbackToken: issuedCallbackToken.rawToken,
          credentials,
        });
      } catch (error) {
        this.logger.warn('Payment gateway initiate threw an exception', {
          event: 'payment.initiate_exception',
          paymentId: currentPaymentId,
          attemptId,
          provider: account.provider.value,
          merchantAccountId: account.id,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        });
        initResult = {
          outcome: 'UNKNOWN',
          reasonCode: 'GATEWAY_COMMUNICATION_ERROR',
          reasonMessage:
            'Unable to confirm gateway initiation; reconciliation required.',
        };
      }

      // Phase 3: short atomic TX to persist initiation outcome + outbox.
      const updatedPayment = await this.transactionRunner.execute(async (tx) => {
        const locked = await this.paymentRepository.findByIdForUpdate(
          currentPaymentId!,
          tx,
        );
        if (!locked) {
          throw new PaymentNotFoundError(currentPaymentId!);
        }
        const persistNow = this.clock.now();
        const expectedVersion = locked.version;

        if (initResult.outcome === 'AWAITING_CUSTOMER') {
          locked.markAttemptAwaitingCustomer({
            attemptId,
            providerTransactionId: initResult.providerTransactionId,
            providerReference: initResult.providerReference,
            redirectUrl: initResult.redirectUrl,
            now: persistNow,
          });
          await this.paymentRepository.update(locked, expectedVersion, tx);
          return locked;
        }

        if (initResult.outcome === 'FAILED_DEFINITIVE') {
          locked.recordAttemptFailed({
            attemptId,
            failureCode: initResult.failureCode,
            failureMessage: initResult.failureMessage,
            actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
            now: persistNow,
          });
          const events = locked.pullDomainEvents();
          await this.paymentRepository.update(locked, expectedVersion, tx);
          await this.outboxRepository.enqueue(events, tx);
          return locked;
        }

        // UNKNOWN outcome blocks retries and automatic fallback!
        locked.recordAttemptUnknown({
          attemptId,
          reasonCode: initResult.reasonCode,
          reasonMessage: initResult.reasonMessage,
          nextReconcileAt: new Date(
            persistNow.getTime() + DEFAULT_RECONCILE_BACKOFF_SECONDS * 1000,
          ),
          actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
          now: persistNow,
        });
        const events = locked.pullDomainEvents();
        await this.paymentRepository.update(locked, expectedVersion, tx);
        await this.outboxRepository.enqueue(events, tx);
        return locked;
      });

      await this.settlementService.recordHealthOutcomeSafe(
        account.id,
        initResult.outcome,
      );

      this.logger.info('Payment attempt initiation completed', {
        event: 'payment.attempt_initiation_completed',
        paymentId: updatedPayment.id,
        attemptId,
        orderId: updatedPayment.orderId,
        organizationId: updatedPayment.organizationId,
        branchId: updatedPayment.branchId,
        provider: account.provider.value,
        merchantAccountId: account.id,
        decisionMode: selected.decisionMode,
        outcome: initResult.outcome,
        paymentStatus: updatedPayment.status,
      });

      if (initResult.outcome !== 'FAILED_DEFINITIVE') {
        return PaymentReadModelMapper.toPaymentReadModel(updatedPayment);
      }

      if (
        !allowFallback ||
        updatedPayment.status === PAYMENT_STATUS.EXPIRED ||
        tryIndex + 1 >= maxAttempts
      ) {
        return PaymentReadModelMapper.toPaymentReadModel(updatedPayment);
      }

      // Check whether another non-tried candidate exists before continuing fallback loop.
      const hasRemaining = effectiveRouting.eligibleCandidates.some(
        (c) =>
          c.entry.automaticEligible && !triedAccountIds.includes(c.account.id),
      );
      if (!hasRemaining) {
        return PaymentReadModelMapper.toPaymentReadModel(updatedPayment);
      }
    }

    throw new RoutingNoEligibleGatewayError(
      'No eligible payment gateway could initiate the payment.',
    );
  }
}

export class ProcessPaymentCallbackCommand {
  constructor(
    readonly input: {
      readonly provider: string;
      readonly attemptId?: string | null;
      readonly headers: Readonly<Record<string, string | string[] | undefined>>;
      readonly query: Readonly<Record<string, string | undefined>>;
      readonly body: Readonly<Record<string, unknown>>;
    },
  ) {}
}

@CommandHandler(ProcessPaymentCallbackCommand)
export class ProcessPaymentCallbackHandler
  implements ICommandHandler<ProcessPaymentCallbackCommand, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT)
    private readonly callbackInboxRepository: PaymentCallbackInboxRepository,
    @Inject(PAYMENT_GATEWAY_REGISTRY)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly settlementService: PaymentSettlementService,
  ) {}

  async execute(
    command: ProcessPaymentCallbackCommand,
  ): Promise<PaymentReadModel> {
    const adapter = this.gatewayRegistry.getAdapter(
      command.input.provider.trim().toUpperCase(),
    );

    const hintAttemptId =
      command.input.attemptId?.trim() ||
      (typeof command.input.query.attemptId === 'string'
        ? command.input.query.attemptId.trim()
        : null) ||
      (typeof command.input.body.attemptId === 'string'
        ? command.input.body.attemptId.trim()
        : null);

    if (!hintAttemptId) {
      throw new PaymentCallbackInvalidError(
        'Callback does not contain a valid payment attempt reference.',
      );
    }

    const payment = await this.paymentRepository.findByAttemptId(hintAttemptId);
    if (!payment) {
      throw new PaymentAttemptNotFoundError(hintAttemptId);
    }

    const attempt = payment.requireAttempt(hintAttemptId);
    if (attempt.provider.value !== adapter.provider) {
      throw new PaymentCallbackInvalidError(
        'Callback provider does not match the payment attempt provider.',
      );
    }

    const account = await this.merchantAccountRepository.findById(
      attempt.merchantAccountId,
    );
    if (!account) {
      throw new PaymentCallbackInvalidError(
        'Merchant account associated with payment attempt was not found.',
      );
    }

    const credentials = this.secretResolver.resolveCredential(
      account.credentialSecretRef.value,
    );
    if (!credentials) {
      throw new PaymentCredentialUnavailableError();
    }

    const validation = adapter.validateCallback({
      headers: command.input.headers,
      query: command.input.query,
      body: command.input.body,
      expectedCallbackTokenHash: attempt.callbackTokenHash,
      credentials,
    });

    if (!validation.valid) {
      throw new PaymentCallbackInvalidError(
        validation.reasonCode ?? 'Callback signature/token validation failed.',
      );
    }

    const dedupKey =
      validation.deduplicationKey ??
      `${validation.eventKind}:${attempt.id}:${validation.providerTransactionId ?? 'none'}`;

    const inbox = await this.callbackInboxRepository.tryRecord({
      provider: adapter.provider,
      merchantAccountId: account.id,
      paymentAttemptId: attempt.id,
      deduplicationKey: dedupKey,
      eventKind: validation.eventKind,
      sanitizedSummary: validation.reasonCode ?? 'RECEIVED',
      now: this.clock.now(),
    });

    // Even if duplicate, return current verified payment state idempotently without re-settling.
    if (inbox.isDuplicate && payment.isSettled()) {
      return PaymentReadModelMapper.toPaymentReadModel(payment);
    }

    const callbackParams: Record<string, string> = {};
    for (const [k, v] of Object.entries(command.input.query)) {
      if (typeof v === 'string') {
        callbackParams[k] = v;
      }
    }

    // Browser redirect / callback is NEVER proof of settlement: always verify server-to-server!
    const verifiedPayment = await this.settlementService.verifyOrInquireAttempt(
      {
        attemptId: attempt.id,
        mode: 'VERIFY',
        actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
        callbackParams,
        providerTransactionIdHint: validation.providerTransactionId,
        providerReferenceHint: validation.providerReference,
      },
    );

    return PaymentReadModelMapper.toPaymentReadModel(verifiedPayment);
  }
}

export class VerifyPaymentCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly paymentId: string;
      readonly attemptId?: string | null;
    },
  ) {}
}

@CommandHandler(VerifyPaymentCommand)
export class VerifyPaymentHandler
  implements ICommandHandler<VerifyPaymentCommand, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    private readonly settlementService: PaymentSettlementService,
  ) {}

  async execute(command: VerifyPaymentCommand): Promise<PaymentReadModel> {
    const payment = await this.paymentRepository.findById(
      command.input.paymentId,
    );
    if (!payment) {
      throw new PaymentNotFoundError(command.input.paymentId);
    }

    const isOwner = payment.customerId === command.input.actorUserId;
    if (!isOwner) {
      const canManage =
        await this.authorizationPort.canManageOrganizationPayments(
          command.input.actorUserId,
          payment.organizationId,
        );
      if (!canManage) {
        throw new PaymentAuthorizationDeniedError();
      }
    }

    const attempt = command.input.attemptId
      ? payment.requireAttempt(command.input.attemptId)
      : payment.findLatestAttempt();

    if (!attempt) {
      throw new PaymentAttemptNotFoundError(
        command.input.attemptId ?? 'latest',
      );
    }

    const mode =
      attempt.status === PAYMENT_ATTEMPT_STATUS.UNKNOWN ? 'INQUIRE' : 'VERIFY';

    const verified = await this.settlementService.verifyOrInquireAttempt({
      attemptId: attempt.id,
      mode,
      actorType: isOwner
        ? PAYMENT_ACTOR_TYPE.CUSTOMER
        : PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      actorUserId: command.input.actorUserId,
    });

    return PaymentReadModelMapper.toPaymentReadModel(verified);
  }
}

export class ReconcilePaymentCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly paymentId: string;
    },
  ) {}
}

@CommandHandler(ReconcilePaymentCommand)
export class ReconcilePaymentHandler
  implements ICommandHandler<ReconcilePaymentCommand, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    private readonly settlementService: PaymentSettlementService,
  ) {}

  async execute(command: ReconcilePaymentCommand): Promise<PaymentReadModel> {
    const allowed = await this.authorizationPort.canManageOrganizationPayments(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const payment = await this.paymentRepository.findById(
      command.input.paymentId,
    );
    if (!payment || payment.organizationId !== command.input.organizationId) {
      throw new PaymentNotFoundError(command.input.paymentId);
    }

    const attempt =
      payment.findActiveOrUnknownAttempt() ?? payment.findLatestAttempt();
    if (!attempt) {
      return PaymentReadModelMapper.toPaymentReadModel(payment);
    }

    const reconciled = await this.settlementService.verifyOrInquireAttempt({
      attemptId: attempt.id,
      mode: 'INQUIRE',
      actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
      actorUserId: command.input.actorUserId,
    });

    return PaymentReadModelMapper.toPaymentReadModel(reconciled);
  }
}

export class CancelPaymentCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly paymentId: string;
      readonly reason?: string | null;
    },
  ) {}
}

@CommandHandler(CancelPaymentCommand)
export class CancelPaymentHandler
  implements ICommandHandler<CancelPaymentCommand, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(command: CancelPaymentCommand): Promise<PaymentReadModel> {
    const initial = await this.paymentRepository.findById(
      command.input.paymentId,
    );
    if (!initial) {
      throw new PaymentNotFoundError(command.input.paymentId);
    }

    const isOwner = initial.customerId === command.input.actorUserId;
    if (!isOwner) {
      const canManage =
        await this.authorizationPort.canManageOrganizationPayments(
          command.input.actorUserId,
          initial.organizationId,
        );
      if (!canManage) {
        throw new PaymentAuthorizationDeniedError();
      }
    }

    const updated = await this.transactionRunner.execute(async (tx) => {
      const locked = await this.paymentRepository.findByIdForUpdate(
        command.input.paymentId,
        tx,
      );
      if (!locked) {
        throw new PaymentNotFoundError(command.input.paymentId);
      }
      if (locked.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
        throw new PaymentReconciliationRequiredError(locked.id);
      }
      const expectedVersion = locked.version;
      locked.cancel({
        actorType: isOwner
          ? PAYMENT_ACTOR_TYPE.CUSTOMER
          : PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
        actorUserId: command.input.actorUserId,
        reason: command.input.reason,
        now: this.clock.now(),
      });
      const events = locked.pullDomainEvents();
      await this.paymentRepository.update(locked, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return locked;
    });

    return PaymentReadModelMapper.toPaymentReadModel(updated);
  }
}
