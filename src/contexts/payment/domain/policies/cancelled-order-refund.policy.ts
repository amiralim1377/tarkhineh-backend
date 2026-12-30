import {
  REFUND_SOURCE_TYPE,
  type CancelledOrderCategoryForPayment,
  type RefundSourceType,
} from '../types/payment.types.js';
import type { PaymentMoney } from '../value-objects/payment-money.vo.js';
import { BranchRejectionRefundPolicy } from './branch-rejection-refund.policy.js';

export interface CancelledOrderRefundDecision {
  readonly shouldCreateRefundRequest: boolean;
  readonly sourceType:
    | typeof REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION
    | typeof REFUND_SOURCE_TYPE.CANCELLED_ORDER_SETTLEMENT;
  readonly amount: PaymentMoney;
  readonly requiresPolicyRatification: boolean;
  readonly reasonNote: string;
}

/**
 * Determines the refund workflow when an already-cancelled Order has a
 * verified settlement (either synchronous on cancellation or via late callback
 * / reconciliation).
 *
 * Preserves unresolved business rules explicitly:
 * - BRANCH_REJECTED (ADR-025): auto-creates one REQUESTED Refund (provisional
 *   remaining amount under OPEN-16; Organization manager approval mandatory).
 * - OPERATIONAL_FAILURE / SYSTEM_EXPIRED: auto-creates one REQUESTED Refund
 *   under CANCELLED_ORDER_SETTLEMENT awaiting manager approval so captured
 *   funds are never stranded on an unfulfillable Order.
 * - CUSTOMER_REQUESTED / LEGACY_UNCLASSIFIED (OPEN-05): exact policy on
 *   whether customer-cancelled Orders auto-refund or apply cancellation fees is
 *   unresolved; provisional safe behavior creates one REQUESTED Refund tagged
 *   with OPEN-05 review metadata (no money moves until Organization manager
 *   reviews and approves).
 */
export class CancelledOrderRefundPolicy {
  static evaluate(input: {
    readonly cancellationCategory: CancelledOrderCategoryForPayment | null;
    readonly remainingRefundableAmount: PaymentMoney;
  }): CancelledOrderRefundDecision {
    const category = input.cancellationCategory ?? 'LEGACY_UNCLASSIFIED';

    if (category === 'BRANCH_REJECTED') {
      const decision = BranchRejectionRefundPolicy.resolveRequestedAmount({
        remainingRefundableAmount: input.remainingRefundableAmount,
      });
      return {
        shouldCreateRefundRequest: true,
        sourceType: REFUND_SOURCE_TYPE.ORDER_BRANCH_REJECTION,
        amount: decision.amount,
        requiresPolicyRatification: true, // OPEN-16
        reasonNote: decision.reasonNote,
      };
    }

    const reasonByCategory: Record<
      Exclude<CancelledOrderCategoryForPayment, 'BRANCH_REJECTED'>,
      string
    > = {
      OPERATIONAL_FAILURE:
        'CANCELLED_ORDER_OPERATIONAL_FAILURE_PROVISIONAL_FULL_OPEN_05',
      SYSTEM_EXPIRED: 'CANCELLED_ORDER_SYSTEM_EXPIRED_PROVISIONAL_FULL_OPEN_05',
      CUSTOMER_REQUESTED:
        'CANCELLED_ORDER_CUSTOMER_REQUESTED_PROVISIONAL_REVIEW_OPEN_05',
      LEGACY_UNCLASSIFIED:
        'CANCELLED_ORDER_LEGACY_UNCLASSIFIED_PROVISIONAL_REVIEW_OPEN_05',
    };

    const sourceType: RefundSourceType =
      REFUND_SOURCE_TYPE.CANCELLED_ORDER_SETTLEMENT;

    return {
      shouldCreateRefundRequest: true,
      sourceType,
      amount: input.remainingRefundableAmount,
      requiresPolicyRatification: true, // OPEN-05 / OPEN-16
      reasonNote: reasonByCategory[category],
    };
  }
}
