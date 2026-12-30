import { PaymentMoney } from '../value-objects/payment-money.vo.js';

/**
 * Policy determining the initial requested refund amount when a Branch rejects
 * an already-paid Order (ADR-025).
 *
 * OPEN-16: Whether a Branch rejection should ultimately refund the full order
 * amount or a partial amount is NOT yet finalized by the product owner.
 *
 * Provisional safe, reversible boundary: default to requesting the full
 * remaining refundable amount so no money is under-refunded, while keeping the
 * Refund strictly in REQUESTED status until an authorized Organization manager
 * explicitly reviews and approves (or rejects) it before any money moves.
 */
export interface BranchRejectionRefundAmountResult {
  readonly amount: PaymentMoney;
  readonly isProvisionalPolicy: true;
  readonly reasonNote: string;
}

export class BranchRejectionRefundPolicy {
  static resolveRequestedAmount(input: {
    readonly remainingRefundableAmount: PaymentMoney;
    readonly requestedAmountOverride?: PaymentMoney | null;
  }): BranchRejectionRefundAmountResult {
    const amount =
      input.requestedAmountOverride ?? input.remainingRefundableAmount;

    return {
      amount,
      isProvisionalPolicy: true,
      reasonNote: input.requestedAmountOverride
        ? 'BRANCH_REJECTION_REFUND_EXPLICIT_AMOUNT'
        : 'BRANCH_REJECTION_REFUND_PROVISIONAL_FULL_REMAINING_OPEN_16',
    };
  }
}
