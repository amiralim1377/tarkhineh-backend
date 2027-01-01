-- Phase 21 (PAY-MEDIUM-04): Enforce SQL-level financial amount and state invariants on Payment, PaymentAttempt, and Refund tables.

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_order_amount_positive_chk"
    CHECK ("orderPayableAmountInToman" > 0),
  ADD CONSTRAINT "payments_gateway_fee_non_negative_chk"
    CHECK ("gatewayFeeAmountInToman" >= 0),
  ADD CONSTRAINT "payments_payable_sum_chk"
    CHECK ("payableAmountInToman" = "orderPayableAmountInToman" + "gatewayFeeAmountInToman"),
  ADD CONSTRAINT "payments_refunded_range_chk"
    CHECK ("refundedAmountInToman" >= 0 AND "refundedAmountInToman" <= "payableAmountInToman"),
  ADD CONSTRAINT "payments_status_financial_consistency_chk"
    CHECK (
      (("status" NOT IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')) OR "succeededAt" IS NOT NULL)
      AND ("refundedAmountInToman" = 0 OR "status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED'))
      AND ("status" <> 'REFUNDED' OR "refundedAmountInToman" = "payableAmountInToman")
      AND ("status" <> 'PARTIALLY_REFUNDED' OR ("refundedAmountInToman" > 0 AND "refundedAmountInToman" < "payableAmountInToman"))
    );

ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_amount_positive_chk"
    CHECK ("amountInToman" > 0),
  ADD CONSTRAINT "payment_attempts_number_positive_chk"
    CHECK ("attemptNumber" >= 1);

ALTER TABLE "refunds"
  ADD CONSTRAINT "refunds_amount_positive_chk"
    CHECK ("amountInToman" > 0),
  ADD CONSTRAINT "refunds_terminal_completed_at_chk"
    CHECK (("status" NOT IN ('SUCCEEDED', 'REJECTED', 'CANCELLED', 'FAILED')) OR "completedAt" IS NOT NULL),
  ADD CONSTRAINT "refunds_approved_metadata_chk"
    CHECK ("status" <> 'APPROVED' OR "approvedAt" IS NOT NULL);
