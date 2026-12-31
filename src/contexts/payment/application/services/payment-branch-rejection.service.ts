import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';

import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { OrderLifecycleActorType } from '../../../order/domain/types/order-lifecycle-actor-type.type.js';
import type {
  CreateBranchRejectionRefundInput,
  CreateBranchRejectionRefundResult,
  HandleCancelledOrderPaymentInput,
  HandleCancelledOrderPaymentResult,
  PaymentBranchRejectionContract,
} from '../../contracts/payment-branch-rejection.contract.js';
import { Refund } from '../../domain/entities/refund.entity.js';
import { CancelledOrderRefundPolicy } from '../../domain/policies/cancelled-order-refund.policy.js';
import { RefundCapacityPolicy } from '../../domain/policies/refund-capacity.policy.js';
import {
  PAYMENT_ACTOR_TYPE,
  PAYMENT_ATTEMPT_STATUS,
  PAYMENT_STATUS,
  REFUND_SOURCE_TYPE,
  type PaymentActorType,
} from '../../domain/types/payment.types.js';
import { IdempotencyKey } from '../../domain/value-objects/idempotency-key.vo.js';
import {
  PAYMENT_OUTBOX_REPOSITORY_PORT,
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

function mapOrderActorToPaymentActor(
  actorType: OrderLifecycleActorType,
): PaymentActorType {
  switch (actorType) {
    case 'CUSTOMER':
      return PAYMENT_ACTOR_TYPE.CUSTOMER;
    case 'STAFF':
      return PAYMENT_ACTOR_TYPE.STAFF;
    case 'SYSTEM':
    default:
      return PAYMENT_ACTOR_TYPE.SYSTEM;
  }
}

@Injectable()
export class PaymentBranchRejectionService implements PaymentBranchRejectionContract {
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_OUTBOX_REPOSITORY_PORT)
    private readonly outboxRepository: PaymentOutboxRepository,
  ) {}

  async createRefundRequestForBranchRejection(
    input: CreateBranchRejectionRefundInput,
    transactionContext: TransactionContext,
  ): Promise<CreateBranchRejectionRefundResult | null> {
    const result = await this.onOrderCancelled(
      {
        organizationId: input.organizationId,
        branchId: input.branchId,
        orderId: input.orderId,
        isPaid: true,
        cancelledByActorType: 'STAFF',
        cancelledByUserId: input.rejectedByUserId,
        cancellationCategory: 'BRANCH_REJECTED',
        reason: input.reason,
        occurredAt: input.occurredAt,
      },
      transactionContext,
    );
    return result.refundResult;
  }

  async onOrderCancelled(
    input: HandleCancelledOrderPaymentInput,
    transactionContext: TransactionContext,
  ): Promise<HandleCancelledOrderPaymentResult> {
    // Caller holds Rank 1 (orders FOR UPDATE); locking Payment (Rank 2) respects canonical lock DAG.
    const payment = await this.paymentRepository.findByOrderIdForUpdate(
      input.orderId,
      transactionContext,
    );

    if (!payment) {
      return { paymentCancelled: false, refundResult: null };
    }

    if (payment.isSettled() || input.isPaid) {
      if (!payment.isSettled()) {
        return { paymentCancelled: false, refundResult: null };
      }

      const reservedBigInt =
        await this.refundRepository.sumCapacityReservingAmountForPayment(
          payment.id,
          transactionContext,
        );
      const remaining = RefundCapacityPolicy.computeNormalRemainingCapacity({
        payment,
        reservedNonExcessBigInt: reservedBigInt,
      });

      const decision = CancelledOrderRefundPolicy.evaluate({
        cancellationCategory: input.cancellationCategory,
        remainingRefundableAmount: remaining,
      });

      if (!decision.shouldCreateRefundRequest) {
        return { paymentCancelled: false, refundResult: null };
      }

      // Check idempotently under the Payment FOR UPDATE lock BEFORE attempting INSERT
      // so Postgres never aborts the caller's Order cancellation transaction on duplicate source.
      const existing = await this.refundRepository.findBySource(
        payment.id,
        decision.sourceType,
        input.orderId,
        transactionContext,
      );
      if (existing) {
        return {
          paymentCancelled: false,
          refundResult: {
            refundId: existing.id,
            created: false,
            status: existing.status,
            amountInToman: existing.amount.amountInToman,
          },
        };
      }

      if (!remaining.isPositive()) {
        return { paymentCancelled: false, refundResult: null };
      }

      const winningAttempt = payment.getSucceededAttempt();
      if (!winningAttempt || !winningAttempt.providerTransactionId) {
        return { paymentCancelled: false, refundResult: null };
      }

      const idempotencyPrefix =
        decision.sourceType === REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION
          ? 'branch-rejection'
          : 'cancelled-order';
      const idempotencyKey = IdempotencyKey.create(
        `${idempotencyPrefix}:${input.orderId}`,
      );
      const requestFingerprint = createHash('sha256')
        .update(
          JSON.stringify({
            sourceType: decision.sourceType,
            orderId: input.orderId,
            paymentId: payment.id,
          }),
        )
        .digest('hex');

      const requestedByUserId = input.cancelledByUserId ?? payment.customerId;
      const refund = Refund.request({
        organizationId: payment.organizationId,
        branchId: payment.branchId,
        orderId: payment.orderId,
        paymentId: payment.id,
        paymentAttemptId: winningAttempt.id,
        provider: winningAttempt.provider,
        merchantAccountId: winningAttempt.merchantAccountId,
        credentialSecretRef: winningAttempt.credentialSecretRef,
        credentialVersion: winningAttempt.credentialVersion,
        providerTransactionId: winningAttempt.providerTransactionId,
        sourceType: decision.sourceType,
        sourceReferenceId: input.orderId,
        amount: decision.amount,
        idempotencyKey,
        requestFingerprint,
        reason: `${input.reason} (${decision.reasonNote})`.slice(0, 500),
        requestedByUserId,
        requestedByActorType: mapOrderActorToPaymentActor(
          input.cancelledByActorType,
        ),
        now: input.occurredAt,
      });

      await this.refundRepository.save(refund, transactionContext);
      await this.outboxRepository.enqueue(
        refund.pullDomainEvents(),
        transactionContext,
      );

      return {
        paymentCancelled: false,
        refundResult: {
          refundId: refund.id,
          created: true,
          status: refund.status,
          amountInToman: refund.amount.amountInToman,
        },
      };
    }

    // Unpaid Order cancelled: cancel ONLY idle PENDING payments (or unsent CREATED attempts).
    // Never discard INITIATION_PENDING / AWAITING_CUSTOMER / VERIFY_PENDING / UNKNOWN attempts;
    // any subsequent verified settlement will invoke CancelledOrderRefundPolicy automatically.
    const activeAttempt = payment.findActiveOrUnknownAttempt();
    const isIdle =
      payment.status === PAYMENT_STATUS.PENDING ||
      (payment.status === PAYMENT_STATUS.PROCESSING &&
        activeAttempt?.status === PAYMENT_ATTEMPT_STATUS.CREATED);

    if (!isIdle) {
      return { paymentCancelled: false, refundResult: null };
    }

    const expectedVersion = payment.version;
    payment.cancel({
      actorType: mapOrderActorToPaymentActor(input.cancelledByActorType),
      actorUserId: input.cancelledByUserId,
      reason: `ORDER_${input.cancellationCategory}:${input.reason}`.slice(
        0,
        500,
      ),
      now: input.occurredAt,
    });
    const events = payment.pullDomainEvents();
    await this.paymentRepository.update(
      payment,
      expectedVersion,
      transactionContext,
    );
    await this.outboxRepository.enqueue(events, transactionContext);

    return { paymentCancelled: true, refundResult: null };
  }
}
