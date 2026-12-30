import type { Payment } from '../entities/payment.entity.js';
import type { PaymentAttempt } from '../entities/payment-attempt.entity.js';
import {
  InvalidPaymentDataError,
  RefundExceedsRefundableAmountError,
} from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import { PAYMENT_ATTEMPT_STATUS } from '../types/payment.types.js';
import { PaymentMoney } from '../value-objects/payment-money.vo.js';

/**
 * Enforces two strictly isolated financial refund accounting buckets:
 *
 * - Bucket 1 (Authoritative Payment): capacity = payment.payableAmount minus
 *   reserved/succeeded non-EXCESS_PAYMENT refunds against payment.succeededAttemptId.
 * - Bucket 2 (Excess Settlement Attempt): capacity = excessAttempt.amount minus
 *   reserved/succeeded EXCESS_PAYMENT refunds against that specific EXCESS_SETTLED attempt.
 */
export class RefundCapacityPolicy {
  static computeNormalRemainingCapacity(input: {
    readonly payment: Payment;
    readonly reservedNonExcessBigInt: bigint;
  }): PaymentMoney {
    if (!input.payment.isSettled()) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_PAYMENT_NOT_SETTLED,
        'Normal refunds can only be calculated for settled payments.',
      );
    }

    const reserved = PaymentMoney.fromBigIntToman(
      input.reservedNonExcessBigInt,
      'reservedRefundAmount',
      input.payment.currency,
    );
    if (reserved.isGreaterThan(input.payment.payableAmount)) {
      return PaymentMoney.zero(input.payment.currency);
    }
    return input.payment.payableAmount.subtract(reserved);
  }

  static assertNormalRefundFitsCapacity(input: {
    readonly payment: Payment;
    readonly requestedAmount: PaymentMoney;
    readonly reservedNonExcessBigInt: bigint;
  }): void {
    const remaining = this.computeNormalRemainingCapacity(input);
    if (input.requestedAmount.isGreaterThan(remaining)) {
      throw new RefundExceedsRefundableAmountError(
        input.requestedAmount.amountInToman,
        remaining.amountInToman,
      );
    }
  }

  static computeExcessAttemptRemainingCapacity(input: {
    readonly attempt: PaymentAttempt;
    readonly reservedExcessBigInt: bigint;
  }): PaymentMoney {
    if (input.attempt.status !== PAYMENT_ATTEMPT_STATUS.EXCESS_SETTLED) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.REFUND_INVALID,
        `Excess refund capacity applies only to EXCESS_SETTLED attempts (got "${input.attempt.status}").`,
      );
    }

    const reserved = PaymentMoney.fromBigIntToman(
      input.reservedExcessBigInt,
      'reservedExcessRefundAmount',
      input.attempt.currency,
    );
    if (reserved.isGreaterThan(input.attempt.amount)) {
      return PaymentMoney.zero(input.attempt.currency);
    }
    return input.attempt.amount.subtract(reserved);
  }

  static assertExcessRefundFitsCapacity(input: {
    readonly attempt: PaymentAttempt;
    readonly requestedAmount: PaymentMoney;
    readonly reservedExcessBigInt: bigint;
  }): void {
    const remaining = this.computeExcessAttemptRemainingCapacity(input);
    if (input.requestedAmount.isGreaterThan(remaining)) {
      throw new RefundExceedsRefundableAmountError(
        input.requestedAmount.amountInToman,
        remaining.amountInToman,
      );
    }
  }
}
