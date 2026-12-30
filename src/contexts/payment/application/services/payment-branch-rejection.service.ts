import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';

import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type {
  CreateBranchRejectionRefundInput,
  CreateBranchRejectionRefundResult,
  PaymentBranchRejectionContract,
} from '../../contracts/payment-branch-rejection.contract.js';
import { Refund } from '../../domain/entities/refund.entity.js';
import { BranchRejectionRefundPolicy } from '../../domain/policies/branch-rejection-refund.policy.js';
import {
  PAYMENT_ACTOR_TYPE,
  REFUND_SOURCE_TYPE,
} from '../../domain/types/payment.types.js';
import { IdempotencyKey } from '../../domain/value-objects/idempotency-key.vo.js';
import { PaymentMoney } from '../../domain/value-objects/payment-money.vo.js';
import {
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  type PaymentOutboxRepository,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import {
  DuplicateRefundSourceError,
  REFUND_REPOSITORY_PORT,
  type RefundRepository,
} from '../ports/refund.repository.port.js';

@Injectable()
export class PaymentBranchRejectionService
  implements PaymentBranchRejectionContract
{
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
    const payment =
      await this.paymentRepository.findLatestSettledByOrderIdForUpdate(
        input.orderId,
        transactionContext,
      );

    if (!payment || !payment.isSettled()) {
      return null;
    }

    const existing = await this.refundRepository.findBySource(
      payment.id,
      REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
      input.orderId,
      transactionContext,
    );

    if (existing) {
      return {
        refundId: existing.id,
        created: false,
        status: existing.status,
        amountInToman: existing.amount.amountInToman,
      };
    }

    const reservedBigInt =
      await this.refundRepository.sumCapacityReservingAmountForPayment(
        payment.id,
        transactionContext,
      );
    const reserved = PaymentMoney.fromBigIntToman(
      reservedBigInt,
      'reservedRefundAmount',
      payment.currency,
    );

    if (!payment.payableAmount.isGreaterThan(reserved)) {
      return null;
    }

    const remaining = payment.payableAmount.subtract(reserved);
    const winningAttempt = payment.getSucceededAttempt();
    if (!winningAttempt || !winningAttempt.providerTransactionId) {
      return null;
    }

    // OPEN-16: Provisional full remaining amount pending product ratification &
    // mandatory Organization-manager approval before any money moves.
    const policyDecision = BranchRejectionRefundPolicy.resolveRequestedAmount({
      remainingRefundableAmount: remaining,
    });

    const idempotencyKey = IdempotencyKey.create(
      `branch-rejection:${input.orderId}`,
    );
    const requestFingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          sourceType: REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
          orderId: input.orderId,
          paymentId: payment.id,
        }),
      )
      .digest('hex');

    const refund = Refund.request({
      organizationId: payment.organizationId,
      branchId: payment.branchId,
      orderId: payment.orderId,
      paymentId: payment.id,
      paymentAttemptId: winningAttempt.id,
      provider: winningAttempt.provider,
      merchantAccountId: winningAttempt.merchantAccountId,
      providerTransactionId: winningAttempt.providerTransactionId,
      sourceType: REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
      sourceReferenceId: input.orderId,
      amount: policyDecision.amount,
      idempotencyKey,
      requestFingerprint,
      reason: `${input.reason} (${policyDecision.reasonNote})`.slice(0, 500),
      requestedByUserId: input.rejectedByUserId,
      requestedByActorType: PAYMENT_ACTOR_TYPE.STAFF,
      now: input.occurredAt,
    });

    try {
      await this.refundRepository.save(refund, transactionContext);
      await this.outboxRepository.enqueue(
        refund.pullDomainEvents(),
        transactionContext,
      );
    } catch (error) {
      if (error instanceof DuplicateRefundSourceError) {
        const winner = await this.refundRepository.findBySource(
          payment.id,
          REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
          input.orderId,
          transactionContext,
        );
        if (winner) {
          return {
            refundId: winner.id,
            created: false,
            status: winner.status,
            amountInToman: winner.amount.amountInToman,
          };
        }
      }
      throw error;
    }

    return {
      refundId: refund.id,
      created: true,
      status: refund.status,
      amountInToman: refund.amount.amountInToman,
    };
  }
}
