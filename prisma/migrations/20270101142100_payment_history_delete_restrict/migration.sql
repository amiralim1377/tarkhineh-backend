-- Phase 22: Protect Payment & Refund financial history and audit records from accidental ON DELETE CASCADE erasure.

ALTER TABLE "payment_initiation_idempotency"
  DROP CONSTRAINT "payment_initiation_idempotency_paymentId_fkey",
  ADD CONSTRAINT "payment_initiation_idempotency_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_attempts"
  DROP CONSTRAINT "payment_attempts_paymentId_fkey",
  ADD CONSTRAINT "payment_attempts_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_status_history"
  DROP CONSTRAINT "payment_status_history_paymentId_fkey",
  ADD CONSTRAINT "payment_status_history_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "refund_status_history"
  DROP CONSTRAINT "refund_status_history_refundId_fkey",
  ADD CONSTRAINT "refund_status_history_refundId_fkey"
    FOREIGN KEY ("refundId") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_settlement_recoveries"
  DROP CONSTRAINT "payment_settlement_recoveries_attemptId_fkey",
  ADD CONSTRAINT "payment_settlement_recoveries_attemptId_fkey"
    FOREIGN KEY ("attemptId") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
