import { createHash } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/ports/transaction-runner.port.js';
import { Refund } from '../../domain/entities/refund.entity.js';
import { InvalidPaymentDataError } from '../../domain/errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../../domain/errors/payment-error-code.js';
import { RefundCapacityPolicy } from '../../domain/policies/refund-capacity.policy.js';
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
  REFUND_SOURCE_TYPE,
} from '../../domain/types/payment.types.js';
import { IdempotencyKey } from '../../domain/value-objects/idempotency-key.vo.js';
import { PaymentMoney } from '../../domain/value-objects/payment-money.vo.js';
import {
  PaymentAuthorizationDeniedError,
  PaymentConcurrencyConflictAppError,
  PaymentIdempotencyConflictError,
  PaymentNotFoundError,
  RefundNotFoundError,
} from '../errors/payment-application.errors.js';
import { PaymentReadModelMapper } from '../mappers/payment-read-model.mapper.js';
import {
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentAuthorizationPort,
  type PaymentOrderPort,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import {
  DuplicateRefundIdempotencyError,
  REFUND_REPOSITORY_PORT,
  RefundConcurrencyConflictError,
  type RefundRepository,
} from '../ports/refund.repository.port.js';
import type { RefundReadModel } from '../read-models/payment.read-models.js';
import { PaymentRefundExecutionService } from '../services/payment-refund-execution.service.js';

const REFUND_TX_RETRY_OPTIONS = {
  retry: {
    maxAttempts: 3,
    initialDelayMs: 20,
    maxDelayMs: 200,
  },
} as const;

export class RequestRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly paymentId: string;
      readonly paymentAttemptId?: string | null;
      readonly amountInToman: number;
      readonly idempotencyKey: string;
      readonly reason?: string | null;
    },
  ) {}
}

@CommandHandler(RequestRefundCommand)
export class RequestRefundHandler implements ICommandHandler<
  RequestRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(command: RequestRefundCommand): Promise<RefundReadModel> {
    const idempotencyKey = IdempotencyKey.create(command.input.idempotencyKey);
    const requestedAmount = PaymentMoney.fromPositiveToman(
      command.input.amountInToman,
    );
    const requestedPaymentAttemptId =
      command.input.paymentAttemptId?.trim() || null;
    const requestFingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          organizationId: command.input.organizationId,
          paymentId: command.input.paymentId,
          paymentAttemptId: requestedPaymentAttemptId,
          amountInToman: requestedAmount.amountInToman,
          reason: command.input.reason?.trim() ?? null,
        }),
      )
      .digest('hex');

    const initialPayment = await this.paymentRepository.findById(
      command.input.paymentId,
    );
    if (
      !initialPayment ||
      initialPayment.organizationId !== command.input.organizationId
    ) {
      throw new PaymentNotFoundError(command.input.paymentId);
    }

    const allowed = await this.authorizationPort.canRequestRefund(
      command.input.actorUserId,
      initialPayment.organizationId,
      initialPayment.branchId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const existing = await this.refundRepository.findByIdempotencyKey(
      command.input.organizationId,
      idempotencyKey.value,
    );
    if (existing) {
      if (existing.requestFingerprint !== requestFingerprint) {
        throw new PaymentIdempotencyConflictError(idempotencyKey.value);
      }
      return PaymentReadModelMapper.toRefundReadModel(existing);
    }

    try {
      const created = await this.transactionRunner.execute(async (tx) => {
        // Canonical lock order: serialize concurrent refund requests under Payment row lock (Rank 2).
        const lockedPayment = await this.paymentRepository.findByIdForUpdate(
          command.input.paymentId,
          tx,
        );
        if (
          !lockedPayment ||
          lockedPayment.organizationId !== command.input.organizationId
        ) {
          throw new PaymentNotFoundError(command.input.paymentId);
        }

        if (!lockedPayment.isSettled() || !lockedPayment.succeededAttemptId) {
          throw new InvalidPaymentDataError(
            PAYMENT_ERROR_CODE.REFUND_PAYMENT_NOT_SETTLED,
            'Refunds can only be requested for settled payments.',
          );
        }

        const targetAttemptId =
          requestedPaymentAttemptId ?? lockedPayment.succeededAttemptId;
        const targetAttempt = lockedPayment.requireAttempt(targetAttemptId);
        const isExcessRefund =
          targetAttempt.status === PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED &&
          targetAttempt.id !== lockedPayment.succeededAttemptId;

        if (isExcessRefund) {
          const reservedExcessBigInt =
            await this.refundRepository.sumCapacityReservingAmountForAttempt(
              targetAttempt.id,
              tx,
            );
          RefundCapacityPolicy.assertExcessRefundFitsCapacity({
            attempt: targetAttempt,
            requestedAmount,
            reservedExcessBigInt,
          });
        } else {
          if (targetAttempt.id !== lockedPayment.succeededAttemptId) {
            throw new InvalidPaymentDataError(
              PAYMENT_ERROR_CODE.REFUND_INVALID,
              'Manual refund request for authoritative payment must target the settled winning attempt or an EXCESS_SETTLED attempt.',
            );
          }
          const reservedBigInt =
            await this.refundRepository.sumCapacityReservingAmountForPayment(
              lockedPayment.id,
              tx,
            );
          RefundCapacityPolicy.assertNormalRefundFitsCapacity({
            payment: lockedPayment,
            requestedAmount,
            reservedNonExcessBigInt: reservedBigInt,
          });
        }

        if (!targetAttempt.providerTransactionId) {
          throw new InvalidPaymentDataError(
            PAYMENT_ERROR_CODE.REFUND_PAYMENT_NOT_SETTLED,
            'Target settled payment attempt does not have a verified provider transaction reference.',
          );
        }

        const canApprove = await this.authorizationPort.canApproveRefund(
          command.input.actorUserId,
          lockedPayment.organizationId,
        );

        const refund = Refund.request({
          organizationId: lockedPayment.organizationId,
          branchId: lockedPayment.branchId,
          orderId: lockedPayment.orderId,
          paymentId: lockedPayment.id,
          paymentAttemptId: targetAttempt.id,
          provider: targetAttempt.provider,
          merchantAccountId: targetAttempt.merchantAccountId,
          credentialSecretRef: targetAttempt.credentialSecretRef,
          credentialVersion: targetAttempt.credentialVersion,
          providerTransactionId: targetAttempt.providerTransactionId,
          sourceType: isExcessRefund
            ? REFUND_SOURCE_TYPE.EXCESS_PAYMENT
            : REFUND_SOURCE_TYPE.MANUAL_REQUEST,
          sourceReferenceId: null,
          amount: requestedAmount,
          idempotencyKey,
          requestFingerprint,
          reason: command.input.reason,
          requestedByUserId: command.input.actorUserId,
          requestedByActorType: canApprove
            ? PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER
            : PAYMENT_ACTOR_TYPE.STAFF,
          now: this.clock.now(),
        });

        await this.refundRepository.save(refund, tx);
        await this.outboxRepository.enqueue(refund.pullDomainEvents(), tx);
        return refund;
      }, REFUND_TX_RETRY_OPTIONS);

      return PaymentReadModelMapper.toRefundReadModel(created);
    } catch (error) {
      if (error instanceof DuplicateRefundIdempotencyError) {
        const winner = await this.refundRepository.findByIdempotencyKey(
          command.input.organizationId,
          idempotencyKey.value,
        );
        if (winner) {
          if (winner.requestFingerprint !== requestFingerprint) {
            throw new PaymentIdempotencyConflictError(idempotencyKey.value);
          }
          return PaymentReadModelMapper.toRefundReadModel(winner);
        }
      }
      if (error instanceof RefundConcurrencyConflictError) {
        throw new PaymentConcurrencyConflictAppError(
          'Refund',
          command.input.paymentId,
        );
      }
      throw error;
    }
  }
}

export class ApproveRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
      readonly note?: string | null;
    },
  ) {}
}

@CommandHandler(ApproveRefundCommand)
export class ApproveRefundHandler implements ICommandHandler<
  ApproveRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly refundExecutionService: PaymentRefundExecutionService,
  ) {}

  async execute(command: ApproveRefundCommand): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError(
        'Only authorized organization managers can approve refunds.',
      );
    }

    await this.transactionRunner.execute(async (tx) => {
      const locked = await this.refundRepository.findByIdForUpdate(
        command.input.refundId,
        tx,
      );
      if (!locked || locked.organizationId !== command.input.organizationId) {
        throw new RefundNotFoundError(command.input.refundId);
      }
      const expectedVersion = locked.version;
      locked.approve({
        managerUserId: command.input.actorUserId,
        note: command.input.note,
        now: this.clock.now(),
      });
      const events = locked.pullDomainEvents();
      await this.refundRepository.update(locked, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
    }, REFUND_TX_RETRY_OPTIONS);

    // Execute provider refund strictly after approval TX commits.
    const executed = await this.refundExecutionService.executeApprovedRefund(
      command.input.refundId,
    );
    return PaymentReadModelMapper.toRefundReadModel(executed);
  }
}

export class RejectRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
      readonly reason?: string | null;
    },
  ) {}
}

@CommandHandler(RejectRefundCommand)
export class RejectRefundHandler implements ICommandHandler<
  RejectRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(command: RejectRefundCommand): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const updated = await this.transactionRunner.execute(async (tx) => {
      const locked = await this.refundRepository.findByIdForUpdate(
        command.input.refundId,
        tx,
      );
      if (!locked || locked.organizationId !== command.input.organizationId) {
        throw new RefundNotFoundError(command.input.refundId);
      }
      const expectedVersion = locked.version;
      locked.reject({
        managerUserId: command.input.actorUserId,
        reason: command.input.reason,
        now: this.clock.now(),
      });
      const events = locked.pullDomainEvents();
      await this.refundRepository.update(locked, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return locked;
    }, REFUND_TX_RETRY_OPTIONS);

    return PaymentReadModelMapper.toRefundReadModel(updated);
  }
}

export class CancelRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
      readonly reason?: string | null;
    },
  ) {}
}

@CommandHandler(CancelRefundCommand)
export class CancelRefundHandler implements ICommandHandler<
  CancelRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(command: CancelRefundCommand): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const updated = await this.transactionRunner.execute(async (tx) => {
      const locked = await this.refundRepository.findByIdForUpdate(
        command.input.refundId,
        tx,
      );
      if (!locked || locked.organizationId !== command.input.organizationId) {
        throw new RefundNotFoundError(command.input.refundId);
      }
      const expectedVersion = locked.version;
      locked.cancel({
        actorUserId: command.input.actorUserId,
        actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
        reason: command.input.reason,
        now: this.clock.now(),
      });
      const events = locked.pullDomainEvents();
      await this.refundRepository.update(locked, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return locked;
    }, REFUND_TX_RETRY_OPTIONS);

    return PaymentReadModelMapper.toRefundReadModel(updated);
  }
}

export class RetryRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
    },
  ) {}
}

@CommandHandler(RetryRefundCommand)
export class RetryRefundHandler implements ICommandHandler<
  RetryRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    private readonly refundExecutionService: PaymentRefundExecutionService,
  ) {}

  async execute(command: RetryRefundCommand): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    await this.transactionRunner.execute(async (tx) => {
      const initial = await this.refundRepository.findById(
        command.input.refundId,
        tx,
      );
      if (!initial || initial.organizationId !== command.input.organizationId) {
        throw new RefundNotFoundError(command.input.refundId);
      }

      // Consistent lock order: Payment (Rank 2) BEFORE Refund (Rank 5).
      const lockedPayment = await this.paymentRepository.findByIdForUpdate(
        initial.paymentId,
        tx,
      );
      if (!lockedPayment) {
        throw new PaymentNotFoundError(initial.paymentId);
      }
      const lockedRefund = await this.refundRepository.findByIdForUpdate(
        command.input.refundId,
        tx,
      );
      if (!lockedRefund) {
        throw new RefundNotFoundError(command.input.refundId);
      }

      if (lockedRefund.sourceType === REFUND_SOURCE_TYPE.EXCESS_PAYMENT) {
        const targetAttempt = lockedPayment.requireAttempt(
          lockedRefund.paymentAttemptId,
        );
        const reservedExcessBigInt =
          await this.refundRepository.sumCapacityReservingAmountForAttempt(
            targetAttempt.id,
            tx,
            lockedRefund.id,
          );
        RefundCapacityPolicy.assertExcessRefundFitsCapacity({
          attempt: targetAttempt,
          requestedAmount: lockedRefund.amount,
          reservedExcessBigInt,
        });
      } else {
        const reservedBigInt =
          await this.refundRepository.sumCapacityReservingAmountForPayment(
            lockedPayment.id,
            tx,
            lockedRefund.id,
          );
        RefundCapacityPolicy.assertNormalRefundFitsCapacity({
          payment: lockedPayment,
          requestedAmount: lockedRefund.amount,
          reservedNonExcessBigInt: reservedBigInt,
        });
      }

      const expectedVersion = lockedRefund.version;
      lockedRefund.reopenForRetry({
        managerUserId: command.input.actorUserId,
        now: this.clock.now(),
      });
      await this.refundRepository.update(lockedRefund, expectedVersion, tx);
    }, REFUND_TX_RETRY_OPTIONS);

    const executed = await this.refundExecutionService.executeApprovedRefund(
      command.input.refundId,
    );
    return PaymentReadModelMapper.toRefundReadModel(executed);
  }
}

export class CompleteManualRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
      readonly manualReference: string;
      readonly note?: string | null;
    },
  ) {}
}

@CommandHandler(CompleteManualRefundCommand)
export class CompleteManualRefundHandler implements ICommandHandler<
  CompleteManualRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_ORDER_PORT)
    private readonly orderPort: PaymentOrderPort,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: CompleteManualRefundCommand,
  ): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const initialMeta = await this.refundRepository.findById(
      command.input.refundId,
    );
    if (
      !initialMeta ||
      initialMeta.organizationId !== command.input.organizationId
    ) {
      throw new RefundNotFoundError(command.input.refundId);
    }

    const updated = await this.transactionRunner.execute(async (tx) => {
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
        command.input.refundId,
        tx,
      );
      if (
        !lockedRefund ||
        lockedRefund.organizationId !== command.input.organizationId
      ) {
        throw new RefundNotFoundError(command.input.refundId);
      }

      const now = this.clock.now();
      const expectedRefundVersion = lockedRefund.version;
      const expectedPaymentVersion = lockedPayment.version;

      lockedRefund.completeManually({
        managerUserId: command.input.actorUserId,
        manualReference: command.input.manualReference,
        note: command.input.note,
        now,
      });

      if (lockedRefund.sourceType === REFUND_SOURCE_TYPE.EXCESS_PAYMENT) {
        lockedPayment.applyExcessRefundCompleted({
          attemptId: lockedRefund.paymentAttemptId,
          refundedDelta: lockedRefund.amount,
          now,
        });
      } else {
        lockedPayment.applyRefundCompleted({
          refundedDelta: lockedRefund.amount,
          actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
          actorUserId: command.input.actorUserId,
          now,
        });
      }

      const events = [
        ...lockedRefund.pullDomainEvents(),
        ...lockedPayment.pullDomainEvents(),
      ];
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
      await this.outboxRepository.enqueue(events, tx);
      if (lockedRefund.sourceType !== REFUND_SOURCE_TYPE.EXCESS_PAYMENT) {
        await this.orderPort.recordOrderRefundStatus(
          {
            orderId: lockedPayment.orderId,
            paymentId: lockedPayment.id,
            status:
              lockedPayment.status === PAYMENT_STATUS.REFUNDED
                ? 'REFUNDED'
                : 'PARTIALLY_REFUNDED',
            updatedAt: now,
          },
          tx,
        );
      }
      return lockedRefund;
    }, REFUND_TX_RETRY_OPTIONS);

    return PaymentReadModelMapper.toRefundReadModel(updated);
  }
}

export class EscalateRefundToManualCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
      readonly reason: string;
    },
  ) {}
}

@CommandHandler(EscalateRefundToManualCommand)
export class EscalateRefundToManualHandler implements ICommandHandler<
  EscalateRefundToManualCommand,
  RefundReadModel
> {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(
    command: EscalateRefundToManualCommand,
  ): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const updated = await this.transactionRunner.execute(async (tx) => {
      const initial = await this.refundRepository.findById(
        command.input.refundId,
        tx,
      );
      if (!initial || initial.organizationId !== command.input.organizationId) {
        throw new RefundNotFoundError(command.input.refundId);
      }

      const lockedPayment = await this.paymentRepository.findByIdForUpdate(
        initial.paymentId,
        tx,
      );
      if (!lockedPayment) {
        throw new PaymentNotFoundError(initial.paymentId);
      }
      const lockedRefund = await this.refundRepository.findByIdForUpdate(
        command.input.refundId,
        tx,
      );
      if (!lockedRefund) {
        throw new RefundNotFoundError(command.input.refundId);
      }

      if (!lockedRefund.reservesCapacity()) {
        if (lockedRefund.sourceType === REFUND_SOURCE_TYPE.EXCESS_PAYMENT) {
          const targetAttempt = lockedPayment.requireAttempt(
            lockedRefund.paymentAttemptId,
          );
          const reservedExcessBigInt =
            await this.refundRepository.sumCapacityReservingAmountForAttempt(
              targetAttempt.id,
              tx,
              lockedRefund.id,
            );
          RefundCapacityPolicy.assertExcessRefundFitsCapacity({
            attempt: targetAttempt,
            requestedAmount: lockedRefund.amount,
            reservedExcessBigInt,
          });
        } else {
          const reservedBigInt =
            await this.refundRepository.sumCapacityReservingAmountForPayment(
              lockedPayment.id,
              tx,
              lockedRefund.id,
            );
          RefundCapacityPolicy.assertNormalRefundFitsCapacity({
            payment: lockedPayment,
            requestedAmount: lockedRefund.amount,
            reservedNonExcessBigInt: reservedBigInt,
          });
        }
      }

      const expectedVersion = lockedRefund.version;
      lockedRefund.requireManualHandling({
        reason: command.input.reason,
        actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
        actorUserId: command.input.actorUserId,
        now: this.clock.now(),
      });
      const events = lockedRefund.pullDomainEvents();
      await this.refundRepository.update(lockedRefund, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return lockedRefund;
    }, REFUND_TX_RETRY_OPTIONS);

    return PaymentReadModelMapper.toRefundReadModel(updated);
  }
}

export class FailManualRefundCommand {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
      readonly reason: string;
    },
  ) {}
}

@CommandHandler(FailManualRefundCommand)
export class FailManualRefundHandler implements ICommandHandler<
  FailManualRefundCommand,
  RefundReadModel
> {
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async execute(command: FailManualRefundCommand): Promise<RefundReadModel> {
    const allowed = await this.authorizationPort.canApproveRefund(
      command.input.actorUserId,
      command.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const updated = await this.transactionRunner.execute(async (tx) => {
      const locked = await this.refundRepository.findByIdForUpdate(
        command.input.refundId,
        tx,
      );
      if (!locked || locked.organizationId !== command.input.organizationId) {
        throw new RefundNotFoundError(command.input.refundId);
      }
      const expectedVersion = locked.version;
      locked.markFailed({
        failureCode: 'MANUAL_REFUND_FAILED',
        failureMessage: command.input.reason,
        actorType: PAYMENT_ACTOR_TYPE.ORGANIZATION_MANAGER,
        actorUserId: command.input.actorUserId,
        now: this.clock.now(),
      });
      const events = locked.pullDomainEvents();
      await this.refundRepository.update(locked, expectedVersion, tx);
      await this.outboxRepository.enqueue(events, tx);
      return locked;
    }, REFUND_TX_RETRY_OPTIONS);

    return PaymentReadModelMapper.toRefundReadModel(updated);
  }
}
