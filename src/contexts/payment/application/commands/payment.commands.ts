import { randomUUID } from 'node:crypto';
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
import { MerchantAccount } from '../../domain/entities/merchant-account.entity.js';
import { Payment } from '../../domain/entities/payment.entity.js';
import { PaymentInitiationOperation } from '../../domain/entities/payment-initiation-operation.entity.js';
import {
  PaymentAlreadySettledError,
  PaymentAttemptBlockedError,
  RoutingNoEligibleGatewayError,
} from '../../domain/errors/payment-domain.errors.js';
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_CALLBACK_INBOX_STATUS,
  PAYMENT_INITIATION_STATUS,
  PAYMENT_STATUS,
} from '../../domain/types/payment.types.js';
import { IdempotencyKey } from '../../domain/value-objects/idempotency-key.vo.js';
import {
  computePaymentInitiationFingerprintV2,
  matchesInitiationFingerprint,
  normalizeInitiationFallbackFlag,
} from '../../domain/value-objects/payment-initiation-fingerprint.vo.js';
import { PaymentMoney } from '../../domain/value-objects/payment-money.vo.js';
import {
  PaymentAttemptNotFoundError,
  PaymentAuthorizationDeniedError,
  PaymentCallbackInvalidError,
  PaymentCredentialUnavailableError,
  PaymentIdempotencyConflictError,
  PaymentInitiationInProgressError,
  PaymentInitiationReplayExpiredError,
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
  type ResolvedGatewayCredentials,
} from '../ports/payment-secret-resolver.port.js';
import {
  DuplicateInitiationOperationError,
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT,
  PAYMENT_CONFIG_PORT,
  PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT,
  type PaymentAuthorizationPort,
  type PaymentCallbackInboxRepository,
  type PaymentConfigPort,
  type PaymentInitiationOperationRepository,
  type PaymentOrderPort,
  type PaymentOutboxRepository,
  type PaymentSettlementRecoveryRepository,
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
const PAYMENT_TX_RETRY_OPTIONS = {
  retry: {
    maxAttempts: 3,
    initialDelayMs: 20,
    maxDelayMs: 200,
  },
} as const;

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
export class InitiatePaymentHandler implements ICommandHandler<
  InitiatePaymentCommand,
  PaymentReadModel
> {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_ORDER_PORT)
    private readonly orderPort: PaymentOrderPort,
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_GATEWAY_REGISTRY)
    private readonly gatewayRegistry: PaymentGatewayRegistry,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
    @Inject(PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT)
    private readonly initiationOperationRepository: PaymentInitiationOperationRepository,
    @Inject(PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT)
    private readonly settlementRecoveryRepository: PaymentSettlementRecoveryRepository,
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

    const orderSnapshot =
      await this.orderPort.findOrderPaymentSnapshot(orderId);
    if (!orderSnapshot) {
      throw new PaymentOrderNotFoundError(orderId);
    }
    if (orderSnapshot.customerId !== customerId) {
      throw new PaymentAuthorizationDeniedError(
        'Customer does not own this order.',
      );
    }

    const allowFallback = normalizeInitiationFallbackFlag(
      selectedAccountId,
      command.input.allowAutomaticFallback,
    );
    const fingerprintInput = {
      organizationId: orderSnapshot.organizationId,
      orderId,
      customerId,
      selectedMerchantAccountId: selectedAccountId,
      allowAutomaticFallback: allowFallback,
    } as const;
    const requestFingerprint =
      computePaymentInitiationFingerprintV2(fingerprintInput);

    // 1. Operation-level replay check on payment_initiation_idempotency.
    const replayNow = this.clock.now();
    const existingOp =
      await this.initiationOperationRepository.findByIdempotencyKey(
        orderSnapshot.organizationId,
        idempotencyKey.value,
      );
    if (existingOp) {
      if (
        !matchesInitiationFingerprint({
          storedFingerprint: existingOp.requestFingerprint,
          fingerprintVersion: existingOp.fingerprintVersion,
          request: fingerprintInput,
        })
      ) {
        throw new PaymentIdempotencyConflictError(idempotencyKey.value);
      }

      if (
        existingOp.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS &&
        !existingOp.isLeaseExpired(replayNow)
      ) {
        throw new PaymentInitiationInProgressError(idempotencyKey.value);
      }

      if (existingOp.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS) {
        const recovered = await this.recoverExpiredLease({
          organizationId: orderSnapshot.organizationId,
          orderId,
          paymentId: existingOp.paymentId,
          idempotencyKey: idempotencyKey.value,
          fingerprintInput,
        });
        if (
          recovered.operation.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS
        ) {
          throw new PaymentInitiationInProgressError(idempotencyKey.value);
        }
        return PaymentReadModelMapper.toPaymentReadModel(recovered.payment, {
          initiationOperation: recovered.operation,
          isReplay: true,
          redactExpiredRedirects: true,
        });
      }

      const replayPayment = await this.paymentRepository.findById(
        existingOp.paymentId,
      );
      if (!replayPayment) {
        throw new PaymentNotFoundError(existingOp.paymentId);
      }
      this.assertReplayWindowOpenOrSafeState({
        operation: existingOp,
        payment: replayPayment,
        now: replayNow,
        idempotencyKey: idempotencyKey.value,
      });
      return PaymentReadModelMapper.toPaymentReadModel(replayPayment, {
        initiationOperation: existingOp,
        isReplay: true,
        redactExpiredRedirects: true,
        now: replayNow,
      });
    }

    // 2. Legacy backfill fallback if row predates payment_initiation_idempotency.
    const legacyByIdempotency =
      await this.paymentRepository.findByIdempotencyKey(
        orderSnapshot.organizationId,
        idempotencyKey.value,
      );
    if (legacyByIdempotency) {
      if (
        legacyByIdempotency.requestFingerprint &&
        !matchesInitiationFingerprint({
          storedFingerprint: legacyByIdempotency.requestFingerprint,
          fingerprintVersion: 1,
          request: fingerprintInput,
        })
      ) {
        throw new PaymentIdempotencyConflictError(idempotencyKey.value);
      }
      return PaymentReadModelMapper.toPaymentReadModel(legacyByIdempotency, {
        isReplay: true,
        redactExpiredRedirects: true,
      });
    }

    // 3. Fast pre-flight checks (non-authoritative; authoritative check runs under orders FOR UPDATE inside Phase 1 TX).
    if (!orderSnapshot.paymentEligible) {
      throw new PaymentOrderNotEligibleError(
        orderId,
        `Order status "${orderSnapshot.orderStatus}" / paymentStatus "${orderSnapshot.paymentStatus}" cannot accept online payment.`,
      );
    }

    const existingPreFlight =
      await this.paymentRepository.findByOrderId(orderId);
    if (existingPreFlight) {
      if (existingPreFlight.isSettled()) {
        throw new PaymentAlreadySettledError(existingPreFlight.id);
      }
      if (existingPreFlight.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
        throw new PaymentReconciliationRequiredError(existingPreFlight.id);
      }
      const pendingPreFlightRecovery =
        await this.settlementRecoveryRepository.findUnresolvedByPaymentId(
          existingPreFlight.id,
        );
      if (pendingPreFlightRecovery) {
        throw new PaymentReconciliationRequiredError(existingPreFlight.id);
      }
      const blocking = existingPreFlight.findActiveOrUnknownAttempt();
      if (blocking) {
        throw new PaymentAttemptBlockedError(
          existingPreFlight.id,
          blocking.status,
        );
      }
      if (
        existingPreFlight.pricingQuoteId !== orderSnapshot.pricingQuoteId ||
        existingPreFlight.orderPayableAmount.amountInToman !==
          orderSnapshot.orderPayableAmountInToman
      ) {
        throw new PaymentOrderNotEligibleError(
          orderId,
          'Order pricing quote changed since payment obligation was created.',
        );
      }
    }

    const effectiveRouting = await this.routingService.resolveEffectiveRouting({
      organizationId: orderSnapshot.organizationId,
      branchId: orderSnapshot.branchId,
      currency: orderSnapshot.currency,
    });

    const maxAttempts = allowFallback
      ? Math.max(1, effectiveRouting.eligibleCandidates.length)
      : 1;
    const triedAccountIds: string[] = [];

    const config = this.configPort.getConfig();
    const leaseOwner = `initiate:${randomUUID()}`;
    let currentOperationId: string | null = null;
    let lastFailedPayment: Payment | null = null;

    for (let tryIndex = 0; tryIndex < maxAttempts; tryIndex += 1) {
      const selected = this.routingService.selectCandidate({
        effective: effectiveRouting,
        selectedMerchantAccountId: selectedAccountId,
        excludeMerchantAccountIds: triedAccountIds,
        isFallbackAttempt: tryIndex > 0,
      });

      const credentials = this.secretResolver.resolveCredential(
        selected.candidate.account.credentialSecretRef.value,
        {
          organizationId: selected.candidate.account.organizationId,
          credentialVersion: selected.candidate.account.activeCredentialVersion,
        },
      );
      if (!credentials) {
        triedAccountIds.push(selected.candidate.account.id);
        const hasMoreWithCreds =
          allowFallback &&
          effectiveRouting.eligibleCandidates.some(
            (c) =>
              c.entry.automaticEligible &&
              !triedAccountIds.includes(c.account.id) &&
              Boolean(
                this.secretResolver.resolveCredential(
                  c.account.credentialSecretRef.value,
                  {
                    organizationId: c.account.organizationId,
                    credentialVersion: c.account.activeCredentialVersion,
                  },
                ),
              ),
          );
        if (hasMoreWithCreds) {
          continue;
        }
        if (currentOperationId && lastFailedPayment) {
          const finalizedOp = await this.finalizeOperationFailed({
            operationId: currentOperationId,
            failureCode: 'NO_MORE_ELIGIBLE_CREDENTIALS',
          });
          return PaymentReadModelMapper.toPaymentReadModel(lastFailedPayment, {
            initiationOperation: finalizedOp,
          });
        }
        throw new PaymentCredentialUnavailableError();
      }

      const issuedCallbackToken = this.tokenFactory.create({ byteLength: 32 });

      // Phase 1: short atomic TX in canonical lock order orders(1) -> payments(2) -> payment_initiation_idempotency(3) -> payment_attempts(4).
      type Phase1Outcome =
        | {
            readonly kind: 'CREATED';
            readonly paymentId: string;
            readonly attemptId: string;
            readonly payableAmountInToman: number;
            readonly currency: Payment['currency'];
            readonly organizationId: string;
            readonly branchId: string;
            readonly orderId: string;
            readonly operation: PaymentInitiationOperation;
            readonly merchantAccount: MerchantAccount;
            readonly credentials: ResolvedGatewayCredentials;
          }
        | {
            readonly kind: 'REPLAY';
            readonly payment: Payment;
            readonly operation: PaymentInitiationOperation | null;
          };

      let phase1Result: Phase1Outcome;
      try {
        phase1Result = await this.transactionRunner.execute(async (tx) => {
          const now = this.clock.now();
          const leaseExpiresAt = new Date(
            now.getTime() + config.initiationLeaseSeconds * 1000,
          );
          const replayExpiresAt = new Date(
            now.getTime() + config.initiationReplayWindowSeconds * 1000,
          );

          // Rank 1: Always lock authoritative Order row first on EVERY attempt (create, reuse, reopen, fallback).
          const lockedOrder =
            await this.orderPort.findOrderPaymentSnapshotForUpdate(orderId, tx);
          if (!lockedOrder) {
            throw new PaymentOrderNotFoundError(orderId);
          }
          if (lockedOrder.customerId !== customerId) {
            throw new PaymentAuthorizationDeniedError(
              'Customer does not own this order.',
            );
          }

          let op =
            await this.initiationOperationRepository.findByIdempotencyKeyForUpdate(
              lockedOrder.organizationId,
              idempotencyKey.value,
              tx,
            );
          if (op) {
            if (
              !matchesInitiationFingerprint({
                storedFingerprint: op.requestFingerprint,
                fingerprintVersion: op.fingerprintVersion,
                request: fingerprintInput,
              })
            ) {
              throw new PaymentIdempotencyConflictError(idempotencyKey.value);
            }

            if (tryIndex === 0) {
              if (
                op.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS &&
                !op.isLeaseExpired(now)
              ) {
                throw new PaymentInitiationInProgressError(
                  idempotencyKey.value,
                );
              }
              if (op.status !== PAYMENT_INITIATION_STATUS.IN_PROGRESS) {
                const lockedPaymentReplay =
                  await this.paymentRepository.findByOrderIdForUpdate(
                    orderId,
                    tx,
                  );
                if (!lockedPaymentReplay) {
                  throw new PaymentNotFoundError(op.paymentId);
                }
                this.assertReplayWindowOpenOrSafeState({
                  operation: op,
                  payment: lockedPaymentReplay,
                  now,
                  idempotencyKey: idempotencyKey.value,
                });
                return {
                  kind: 'REPLAY' as const,
                  payment: lockedPaymentReplay,
                  operation: op,
                };
              }
            }
          }

          if (!lockedOrder.paymentEligible) {
            if (tryIndex > 0 && op) {
              const lockedPaymentAbort =
                await this.paymentRepository.findByOrderIdForUpdate(
                  orderId,
                  tx,
                );
              const opExpectedVersion = op.version;
              op.markFailed({
                failureCode: 'ORDER_NO_LONGER_ELIGIBLE',
                now,
              });
              await this.initiationOperationRepository.update(
                op,
                opExpectedVersion,
                tx,
              );
              if (lockedPaymentAbort) {
                return {
                  kind: 'REPLAY' as const,
                  payment: lockedPaymentAbort,
                  operation: op,
                };
              }
            }
            throw new PaymentOrderNotEligibleError(
              orderId,
              `Order status "${lockedOrder.orderStatus}" / paymentStatus "${lockedOrder.paymentStatus}" cannot accept online payment.`,
            );
          }

          // Rank 2: Lock Payment for Order (one Payment obligation per Order under Option A).
          let payment = await this.paymentRepository.findByOrderIdForUpdate(
            orderId,
            tx,
          );
          let isNewPayment = false;

          if (!payment) {
            isNewPayment = true;
            payment = Payment.create({
              organizationId: lockedOrder.organizationId,
              branchId: lockedOrder.branchId,
              orderId: lockedOrder.orderId,
              customerId: lockedOrder.customerId,
              pricingQuoteId: lockedOrder.pricingQuoteId,
              orderPayableAmount: PaymentMoney.fromPositiveToman(
                lockedOrder.orderPayableAmountInToman,
                lockedOrder.currency,
              ),
              gatewayFeeAmount: PaymentMoney.fromToman(
                lockedOrder.gatewayFeeAmountInToman,
                lockedOrder.currency,
              ),
              idempotencyKey: null,
              requestFingerprint: null,
              expiresAt: new Date(
                now.getTime() + config.defaultTimeoutSeconds * 1000,
              ),
              now,
            });
          } else {
            if (payment.isSettled()) {
              throw new PaymentAlreadySettledError(payment.id);
            }
            if (payment.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
              throw new PaymentReconciliationRequiredError(payment.id);
            }
            const unresolvedRecovery =
              await this.settlementRecoveryRepository.findUnresolvedByPaymentId(
                payment.id,
                tx,
              );
            if (unresolvedRecovery) {
              throw new PaymentReconciliationRequiredError(payment.id);
            }
            const blocking = payment.findActiveOrUnknownAttempt();
            if (blocking) {
              throw new PaymentAttemptBlockedError(payment.id, blocking.status);
            }
            if (
              payment.pricingQuoteId !== lockedOrder.pricingQuoteId ||
              payment.orderPayableAmount.amountInToman !==
                lockedOrder.orderPayableAmountInToman
            ) {
              throw new PaymentOrderNotEligibleError(
                orderId,
                'Order pricing quote changed since payment obligation was created.',
              );
            }
          }

          // Handle stale expired lease recovery inside the same canonical lock chain.
          if (
            tryIndex === 0 &&
            op &&
            op.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS
          ) {
            const recoveredOp = await this.resolveExpiredInProgressOpInTx({
              payment,
              operation: op,
              now,
              tx,
            });
            return {
              kind: 'REPLAY' as const,
              payment,
              operation: recoveredOp,
            };
          }

          if (
            payment.status === PAYMENT_STATUS.FAILED ||
            payment.status === PAYMENT_STATUS.CANCELLED ||
            payment.status === PAYMENT_STATUS.EXPIRED ||
            (payment.status === PAYMENT_STATUS.PENDING &&
              payment.deadline.isExpired(now))
          ) {
            payment.reopenForNewAttempt({
              expiresAt: new Date(
                now.getTime() + config.defaultTimeoutSeconds * 1000,
              ),
              actorType: PAYMENT_ACTOR_TYPE.CUSTOMER,
              actorUserId: customerId,
              now,
            });
          }

          let isNewOp = false;
          if (!op) {
            isNewOp = true;
            op = PaymentInitiationOperation.start({
              organizationId: lockedOrder.organizationId,
              orderId: lockedOrder.orderId,
              customerId: lockedOrder.customerId,
              paymentId: payment.id,
              idempotencyKey,
              requestFingerprint,
              fingerprintVersion: 2,
              leaseOwner,
              leaseExpiresAt,
              replayExpiresAt,
              now,
            });
          }

          // Persist Payment first if new (no attempts yet) -> persist Operation (FK to payments) -> add Attempt (FK to operation) -> update both.
          let expectedPaymentVersion = payment.version;
          if (isNewPayment) {
            await this.paymentRepository.save(payment, tx);
            expectedPaymentVersion = 1;
          }

          const lockedAccount =
            await this.merchantAccountRepository.findByIdForUpdate(
              selected.candidate.account.id,
              tx,
            );
          if (
            !lockedAccount ||
            lockedAccount.organizationId !== lockedOrder.organizationId ||
            !lockedAccount.isActiveForRouting(config.activeEnvironment) ||
            !lockedAccount.isEligibleForBranch(lockedOrder.branchId)
          ) {
            throw new RoutingNoEligibleGatewayError(
              'Selected merchant account is no longer active or eligible for this branch.',
            );
          }

          const pinnedCredentials = this.secretResolver.resolveCredential(
            lockedAccount.credentialSecretRef.value,
            {
              organizationId: lockedAccount.organizationId,
              credentialVersion: lockedAccount.activeCredentialVersion,
            },
          );
          if (!pinnedCredentials) {
            throw new PaymentCredentialUnavailableError();
          }

          let expectedOpVersion = op.version;
          if (isNewOp) {
            await this.initiationOperationRepository.save(op, tx);
            expectedOpVersion = 1;
          }

          const attempt = payment.startAttempt({
            merchantAccountId: lockedAccount.id,
            provider: lockedAccount.provider,
            credentialSecretRef: lockedAccount.credentialSecretRef.value,
            credentialVersion: lockedAccount.activeCredentialVersion,
            routingDecisionMode: selected.decisionMode,
            callbackTokenHash: issuedCallbackToken.tokenHash,
            initiationId: op.id,
            now,
          });
          payment.markAttemptInitiationPending(attempt.id, now);
          op.extendForAttempt({
            attemptId: attempt.id,
            leaseOwner,
            leaseExpiresAt,
            now,
          });

          const events = payment.pullDomainEvents();
          await this.paymentRepository.update(
            payment,
            expectedPaymentVersion,
            tx,
          );
          await this.initiationOperationRepository.update(
            op,
            expectedOpVersion,
            tx,
          );
          await this.outboxRepository.enqueue(events, tx);

          return {
            kind: 'CREATED' as const,
            paymentId: payment.id,
            attemptId: attempt.id,
            payableAmountInToman: payment.payableAmount.amountInToman,
            currency: payment.currency,
            organizationId: payment.organizationId,
            branchId: payment.branchId,
            orderId: payment.orderId,
            operation: op,
            merchantAccount: lockedAccount,
            credentials: pinnedCredentials,
          };
        }, PAYMENT_TX_RETRY_OPTIONS);
      } catch (error) {
        if (
          error instanceof DuplicateInitiationOperationError ||
          error instanceof DuplicatePaymentIdempotencyError ||
          error instanceof DuplicateActivePaymentOrderError ||
          error instanceof DuplicateActivePaymentAttemptError
        ) {
          const winnerOp =
            await this.initiationOperationRepository.findByIdempotencyKey(
              orderSnapshot.organizationId,
              idempotencyKey.value,
            );
          if (winnerOp) {
            if (
              !matchesInitiationFingerprint({
                storedFingerprint: winnerOp.requestFingerprint,
                fingerprintVersion: winnerOp.fingerprintVersion,
                request: fingerprintInput,
              })
            ) {
              throw new PaymentIdempotencyConflictError(idempotencyKey.value);
            }
            if (winnerOp.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS) {
              throw new PaymentInitiationInProgressError(idempotencyKey.value);
            }
            const winnerPayment = await this.paymentRepository.findById(
              winnerOp.paymentId,
            );
            if (winnerPayment) {
              return PaymentReadModelMapper.toPaymentReadModel(winnerPayment, {
                initiationOperation: winnerOp,
                isReplay: true,
                redactExpiredRedirects: true,
                now: this.clock.now(),
              });
            }
          }

          const winnerByOrder =
            await this.paymentRepository.findByOrderId(orderId);
          if (winnerByOrder) {
            if (winnerByOrder.isSettled()) {
              throw new PaymentAlreadySettledError(winnerByOrder.id);
            }
            if (
              winnerByOrder.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION
            ) {
              throw new PaymentReconciliationRequiredError(winnerByOrder.id);
            }
            const unresolvedWinnerRecovery =
              await this.settlementRecoveryRepository.findUnresolvedByPaymentId(
                winnerByOrder.id,
              );
            if (unresolvedWinnerRecovery) {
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

      if (phase1Result.kind === 'REPLAY') {
        return PaymentReadModelMapper.toPaymentReadModel(phase1Result.payment, {
          initiationOperation: phase1Result.operation,
          isReplay: true,
          redactExpiredRedirects: true,
          now: this.clock.now(),
        });
      }

      const paymentId = phase1Result.paymentId;
      const attemptId = phase1Result.attemptId;
      currentOperationId = phase1Result.operation.id;
      const account = phase1Result.merchantAccount;
      const pinnedCredentials = phase1Result.credentials;
      const adapter = this.gatewayRegistry.getAdapter(account.provider.value);
      triedAccountIds.push(account.id);

      // Best-effort pre-HTTP cancellation check (Strategy A optimization: avoids external call if cancelled right after Phase 1 commit).
      const preHttpOrderSnapshot =
        await this.orderPort.findOrderPaymentSnapshot(orderId);
      if (preHttpOrderSnapshot && !preHttpOrderSnapshot.paymentEligible) {
        await this.transactionRunner.execute(async (tx) => {
          await this.orderPort.findOrderPaymentSnapshotForUpdate(orderId, tx);
          const lockedPayment = await this.paymentRepository.findByIdForUpdate(
            paymentId,
            tx,
          );
          const lockedOp =
            await this.initiationOperationRepository.findByIdForUpdate(
              phase1Result.operation.id,
              tx,
            );
          const cancelNow = this.clock.now();
          if (lockedPayment) {
            const pendingAttempt = lockedPayment.requireAttempt(attemptId);
            if (
              pendingAttempt.status ===
              PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING
            ) {
              const expectedPaymentVersion = lockedPayment.version;
              lockedPayment.recordAttemptFailed({
                attemptId,
                failureCode: 'ORDER_CANCELLED_BEFORE_GATEWAY_DISPATCH',
                failureMessage:
                  'Order became ineligible before dispatching gateway request.',
                actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
                now: cancelNow,
              });
              const events = lockedPayment.pullDomainEvents();
              await this.paymentRepository.update(
                lockedPayment,
                expectedPaymentVersion,
                tx,
              );
              await this.outboxRepository.enqueue(events, tx);
            }
          }
          if (
            lockedOp &&
            lockedOp.status === PAYMENT_INITIATION_STATUS.IN_PROGRESS
          ) {
            const expectedOpVersion = lockedOp.version;
            lockedOp.markFailed({
              finalAttemptId: attemptId,
              failureCode: 'ORDER_CANCELLED_BEFORE_GATEWAY_DISPATCH',
              now: cancelNow,
            });
            await this.initiationOperationRepository.update(
              lockedOp,
              expectedOpVersion,
              tx,
            );
          }
        }, PAYMENT_TX_RETRY_OPTIONS);

        throw new PaymentOrderNotEligibleError(
          orderId,
          `Order status "${preHttpOrderSnapshot.orderStatus}" / paymentStatus "${preHttpOrderSnapshot.paymentStatus}" cannot accept online payment.`,
        );
      }

      // Phase 2: external gateway initiation call strictly outside DB transaction.
      let initResult: GatewayInitiationResult;
      try {
        initResult = await adapter.initiatePayment({
          attemptId,
          paymentId,
          orderId: phase1Result.orderId,
          organizationId: phase1Result.organizationId,
          branchId: phase1Result.branchId,
          merchantAccountId: account.id,
          environment: account.environment,
          amountInToman: phase1Result.payableAmountInToman,
          currency: phase1Result.currency,
          callbackUrl: this.configPort.buildCallbackUrl(
            account.provider.value,
            attemptId,
          ),
          callbackToken: issuedCallbackToken.rawToken,
          credentials: pinnedCredentials,
        });
      } catch (error) {
        this.logger.warn('Payment gateway initiate threw an exception', {
          event: 'payment.initiate_exception',
          paymentId,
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

      const canEvaluateMoreFallback =
        allowFallback &&
        tryIndex + 1 < maxAttempts &&
        effectiveRouting.eligibleCandidates.some(
          (c) =>
            c.entry.automaticEligible &&
            !triedAccountIds.includes(c.account.id),
        );

      // Phase 3: short atomic TX to persist initiation outcome + operation state + outbox.
      const phase3Outcome = await this.transactionRunner.execute(async (tx) => {
        const locked = await this.paymentRepository.findByIdForUpdate(
          paymentId,
          tx,
        );
        if (!locked) {
          throw new PaymentNotFoundError(paymentId);
        }
        const lockedOp =
          await this.initiationOperationRepository.findByIdForUpdate(
            phase1Result.operation.id,
            tx,
          );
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
          if (lockedOp) {
            const expectedOpVersion = lockedOp.version;
            lockedOp.markCompleted({
              finalAttemptId: attemptId,
              outcomeCode: 'AWAITING_CUSTOMER',
              now: persistNow,
            });
            await this.initiationOperationRepository.update(
              lockedOp,
              expectedOpVersion,
              tx,
            );
          }
          return { payment: locked, operation: lockedOp };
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

          const willTryFallback =
            canEvaluateMoreFallback &&
            locked.status !== PAYMENT_STATUS.EXPIRED &&
            !locked.isSettled();
          if (lockedOp && !willTryFallback) {
            const expectedOpVersion = lockedOp.version;
            lockedOp.markFailed({
              finalAttemptId: attemptId,
              failureCode: initResult.failureCode,
              now: persistNow,
            });
            await this.initiationOperationRepository.update(
              lockedOp,
              expectedOpVersion,
              tx,
            );
          }
          return { payment: locked, operation: lockedOp };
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

        if (lockedOp) {
          const expectedOpVersion = lockedOp.version;
          lockedOp.markRequiresReconciliation({
            finalAttemptId: attemptId,
            reasonCode: initResult.reasonCode,
            now: persistNow,
          });
          await this.initiationOperationRepository.update(
            lockedOp,
            expectedOpVersion,
            tx,
          );
        }
        return { payment: locked, operation: lockedOp };
      }, PAYMENT_TX_RETRY_OPTIONS);

      lastFailedPayment = phase3Outcome.payment;

      await this.settlementService.recordHealthOutcomeSafe(
        account.id,
        initResult.outcome,
      );

      this.logger.info('Payment attempt initiation completed', {
        event: 'payment.attempt_initiation_completed',
        paymentId: phase3Outcome.payment.id,
        attemptId,
        initiationId: phase1Result.operation.id,
        orderId: phase3Outcome.payment.orderId,
        organizationId: phase3Outcome.payment.organizationId,
        branchId: phase3Outcome.payment.branchId,
        provider: account.provider.value,
        merchantAccountId: account.id,
        decisionMode: selected.decisionMode,
        outcome: initResult.outcome,
        paymentStatus: phase3Outcome.payment.status,
      });

      if (initResult.outcome !== 'FAILED_DEFINITIVE') {
        return PaymentReadModelMapper.toPaymentReadModel(
          phase3Outcome.payment,
          {
            initiationOperation: phase3Outcome.operation,
            redactExpiredRedirects: true,
            now: this.clock.now(),
          },
        );
      }

      if (
        !canEvaluateMoreFallback ||
        phase3Outcome.payment.status === PAYMENT_STATUS.EXPIRED ||
        phase3Outcome.payment.isSettled()
      ) {
        return PaymentReadModelMapper.toPaymentReadModel(
          phase3Outcome.payment,
          {
            initiationOperation: phase3Outcome.operation,
            redactExpiredRedirects: true,
            now: this.clock.now(),
          },
        );
      }
    }

    throw new RoutingNoEligibleGatewayError(
      'No eligible payment gateway could initiate the payment.',
    );
  }

  private async finalizeOperationFailed(input: {
    readonly operationId: string;
    readonly failureCode: string;
  }): Promise<PaymentInitiationOperation | null> {
    return this.transactionRunner.execute(async (tx) => {
      const lockedOp =
        await this.initiationOperationRepository.findByIdForUpdate(
          input.operationId,
          tx,
        );
      if (
        !lockedOp ||
        lockedOp.status !== PAYMENT_INITIATION_STATUS.IN_PROGRESS
      ) {
        return lockedOp;
      }
      const expectedVersion = lockedOp.version;
      lockedOp.markFailed({
        failureCode: input.failureCode,
        now: this.clock.now(),
      });
      await this.initiationOperationRepository.update(
        lockedOp,
        expectedVersion,
        tx,
      );
      return lockedOp;
    }, PAYMENT_TX_RETRY_OPTIONS);
  }

  private async recoverExpiredLease(input: {
    readonly organizationId: string;
    readonly orderId: string;
    readonly paymentId: string;
    readonly idempotencyKey: string;
    readonly fingerprintInput: {
      readonly organizationId: string;
      readonly orderId: string;
      readonly customerId: string;
      readonly selectedMerchantAccountId: string | null;
      readonly allowAutomaticFallback: boolean;
    };
  }): Promise<{
    readonly payment: Payment;
    readonly operation: PaymentInitiationOperation;
  }> {
    return this.transactionRunner.execute(async (tx) => {
      const now = this.clock.now();
      await this.orderPort.findOrderPaymentSnapshotForUpdate(input.orderId, tx);
      const lockedPayment = await this.paymentRepository.findByOrderIdForUpdate(
        input.orderId,
        tx,
      );
      if (!lockedPayment) {
        throw new PaymentNotFoundError(input.paymentId);
      }
      const lockedOp =
        await this.initiationOperationRepository.findByIdempotencyKeyForUpdate(
          input.organizationId,
          input.idempotencyKey,
          tx,
        );
      if (!lockedOp) {
        throw new PaymentIdempotencyConflictError(input.idempotencyKey);
      }
      if (
        !matchesInitiationFingerprint({
          storedFingerprint: lockedOp.requestFingerprint,
          fingerprintVersion: lockedOp.fingerprintVersion,
          request: input.fingerprintInput,
        })
      ) {
        throw new PaymentIdempotencyConflictError(input.idempotencyKey);
      }
      if (
        lockedOp.status !== PAYMENT_INITIATION_STATUS.IN_PROGRESS ||
        !lockedOp.isLeaseExpired(now)
      ) {
        return { payment: lockedPayment, operation: lockedOp };
      }
      const updatedOp = await this.resolveExpiredInProgressOpInTx({
        payment: lockedPayment,
        operation: lockedOp,
        now,
        tx,
      });
      return { payment: lockedPayment, operation: updatedOp };
    }, PAYMENT_TX_RETRY_OPTIONS);
  }

  private assertReplayWindowOpenOrSafeState(input: {
    readonly operation: PaymentInitiationOperation;
    readonly payment: Payment;
    readonly now: Date;
    readonly idempotencyKey: string;
  }): void {
    if (!input.operation.isReplayWindowExpired(input.now)) {
      return;
    }
    if (input.payment.isSettled()) {
      throw new PaymentAlreadySettledError(input.payment.id);
    }
    if (input.payment.status === PAYMENT_STATUS.REQUIRES_RECONCILIATION) {
      throw new PaymentReconciliationRequiredError(input.payment.id);
    }
    const blockingAttempt = input.payment.findActiveOrUnknownAttempt();
    if (blockingAttempt) {
      throw new PaymentAttemptBlockedError(
        input.payment.id,
        blockingAttempt.status,
      );
    }
    throw new PaymentInitiationReplayExpiredError(input.idempotencyKey);
  }

  private async resolveExpiredInProgressOpInTx(input: {
    readonly payment: Payment;
    readonly operation: PaymentInitiationOperation;
    readonly now: Date;
    readonly tx: Parameters<PaymentRepository['save']>[1] & {};
  }): Promise<PaymentInitiationOperation> {
    const expectedOpVersion = input.operation.version;
    const expectedPaymentVersion = input.payment.version;
    const attempt = input.operation.finalAttemptId
      ? (input.payment.attempts.find(
          (item) => item.id === input.operation.finalAttemptId,
        ) ?? null)
      : null;

    if (!attempt) {
      input.operation.markFailed({
        failureCode: 'INITIATION_LEASE_EXPIRED_WITHOUT_ATTEMPT',
        now: input.now,
      });
      await this.initiationOperationRepository.update(
        input.operation,
        expectedOpVersion,
        input.tx,
      );
      return input.operation;
    }

    if (
      attempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER
    ) {
      input.operation.markCompleted({
        finalAttemptId: attempt.id,
        outcomeCode: attempt.status,
        now: input.now,
      });
      await this.initiationOperationRepository.update(
        input.operation,
        expectedOpVersion,
        input.tx,
      );
      return input.operation;
    }

    if (attempt.status === PAYMENT_ATTEMPT_STATUS.FAILED) {
      input.operation.markFailed({
        finalAttemptId: attempt.id,
        failureCode: attempt.failureCode ?? 'ATTEMPT_FAILED_DEFINITIVE',
        now: input.now,
      });
      await this.initiationOperationRepository.update(
        input.operation,
        expectedOpVersion,
        input.tx,
      );
      return input.operation;
    }

    if (
      attempt.status === PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING
    ) {
      input.payment.recordAttemptUnknown({
        attemptId: attempt.id,
        reasonCode: 'INITIATION_LEASE_EXPIRED',
        reasonMessage:
          'Initiation lease expired before outcome persistence; reconciliation required.',
        nextReconcileAt: input.now,
        actorType: PAYMENT_ACTOR_TYPE.SYSTEM,
        now: input.now,
      });
      const events = input.payment.pullDomainEvents();
      await this.paymentRepository.update(
        input.payment,
        expectedPaymentVersion,
        input.tx,
      );
      await this.outboxRepository.enqueue(events, input.tx);
    }

    input.operation.markRequiresReconciliation({
      finalAttemptId: attempt.id,
      reasonCode: 'INITIATION_LEASE_EXPIRED',
      now: input.now,
    });
    await this.initiationOperationRepository.update(
      input.operation,
      expectedOpVersion,
      input.tx,
    );
    return input.operation;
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
export class ProcessPaymentCallbackHandler implements ICommandHandler<
  ProcessPaymentCallbackCommand,
  PaymentReadModel
> {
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
    @Inject(PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT)
    private readonly settlementRecoveryRepository: PaymentSettlementRecoveryRepository,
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
    if (!account || account.organizationId !== payment.organizationId) {
      throw new PaymentCallbackInvalidError(
        'Merchant account associated with payment attempt was not found.',
      );
    }

    const credentials = this.secretResolver.resolveCredential(
      attempt.credentialSecretRef ?? account.credentialSecretRef.value,
      {
        organizationId: account.organizationId,
        credentialVersion: attempt.credentialVersion,
      },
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

    const now = this.clock.now();
    const isBrowserTokenCallback = validation.eventKind === 'CALLBACK';
    if (
      isBrowserTokenCallback &&
      now.getTime() > payment.expiresAt.getTime()
    ) {
      throw new PaymentCallbackInvalidError('Callback token has expired.');
    }

    const dedupKey =
      validation.deduplicationKey ??
      `${validation.eventKind}:${attempt.id}:${validation.providerTransactionId ?? 'none'}`;

    if (
      isBrowserTokenCallback &&
      attempt.status !== PAYMENT_ATTEMPT_STATUS.AWAITING_CUSTOMER &&
      attempt.status !== PAYMENT_ATTEMPT_STATUS.VERIFY_PENDING &&
      attempt.status !== PAYMENT_ATTEMPT_STATUS.INITIATION_PENDING
    ) {
      throw new PaymentCallbackInvalidError(
        'Callback token has already been consumed.',
      );
    }

    const inbox = await this.callbackInboxRepository.tryRecord({
      provider: adapter.provider,
      merchantAccountId: account.id,
      paymentAttemptId: attempt.id,
      deduplicationKey: dedupKey,
      eventKind: validation.eventKind,
      sanitizedSummary: validation.reasonCode ?? 'RECEIVED',
      now,
    });

    if (
      isBrowserTokenCallback &&
      inbox.isDuplicate &&
      inbox.status === PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED
    ) {
      throw new PaymentCallbackInvalidError(
        'Callback token has already been consumed.',
      );
    }

    // Only short-circuit when this exact signed webhook key was previously PROCESSED and no settlement recovery remains pending.
    const pendingRecovery =
      await this.settlementRecoveryRepository.findByAttemptId(attempt.id);
    if (
      !isBrowserTokenCallback &&
      inbox.isDuplicate &&
      inbox.status === PAYMENT_CALLBACK_INBOX_STATUS.PROCESSED &&
      (attempt.status === PAYMENT_ATTEMPT_STATUS.SUCCEEDED ||
        attempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED) &&
      (!pendingRecovery || pendingRecovery.status === 'APPLIED')
    ) {
      return PaymentReadModelMapper.toPaymentReadModel(payment, {
        redactExpiredRedirects: true,
        now,
      });
    }

    const callbackParams: Record<string, string> = {};
    for (const [k, v] of Object.entries(command.input.query)) {
      if (typeof v === 'string') {
        callbackParams[k] = v;
      }
    }

    // Browser redirect / callback is NEVER proof of settlement: always verify server-to-server!
    try {
      const verifiedPayment =
        await this.settlementService.verifyOrInquireAttempt({
          attemptId: attempt.id,
          mode: 'VERIFY',
          actorType: PAYMENT_ACTOR_TYPE.PROVIDER,
          callbackParams,
          providerTransactionIdHint: validation.providerTransactionId,
          providerReferenceHint: validation.providerReference,
          callbackInboxRef: {
            provider: adapter.provider,
            merchantAccountId: account.id,
            deduplicationKey: dedupKey,
          },
        });

      return PaymentReadModelMapper.toPaymentReadModel(verifiedPayment, {
        redactExpiredRedirects: true,
        now,
      });
    } catch (error) {
      await this.callbackInboxRepository.markRetryableFailure({
        provider: adapter.provider,
        merchantAccountId: account.id,
        deduplicationKey: dedupKey,
        errorCode:
          error instanceof Error ? error.name : 'CALLBACK_PROCESSING_ERROR',
        now: this.clock.now(),
      });
      throw error;
    }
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
export class VerifyPaymentHandler implements ICommandHandler<
  VerifyPaymentCommand,
  PaymentReadModel
> {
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
      : (payment.findActiveOrUnknownAttempt() ?? payment.findLatestAttempt());

    if (!attempt) {
      throw new PaymentAttemptNotFoundError(
        command.input.attemptId ?? 'latest',
      );
    }

    const mode =
      attempt.status === PAYMENT_ATTEMPT_STATUS.UNKNOWN ||
      attempt.status === PAYMENT_ATTEMPT_STATUS.MANUAL_REVIEW_REQUIRED
        ? 'INQUIRE'
        : 'VERIFY';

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
      readonly attemptId?: string | null;
    },
  ) {}
}

@CommandHandler(ReconcilePaymentCommand)
export class ReconcilePaymentHandler implements ICommandHandler<
  ReconcilePaymentCommand,
  PaymentReadModel
> {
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

    const attempt = command.input.attemptId
      ? payment.requireAttempt(command.input.attemptId)
      : (payment.findActiveOrUnknownAttempt() ?? payment.findLatestAttempt());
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
export class CancelPaymentHandler implements ICommandHandler<
  CancelPaymentCommand,
  PaymentReadModel
> {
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
    }, PAYMENT_TX_RETRY_OPTIONS);

    return PaymentReadModelMapper.toPaymentReadModel(updated);
  }
}
