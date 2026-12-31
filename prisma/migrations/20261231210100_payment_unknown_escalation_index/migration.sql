-- Step 2: update active attempt partial unique index after MANUAL_REVIEW_REQUIRED enum commit.
DROP INDEX IF EXISTS "payment_attempts_active_payment_key";

CREATE UNIQUE INDEX "payment_attempts_active_payment_key"
  ON "payment_attempts"("paymentId")
  WHERE ("status" IN ('CREATED', 'INITIATION_PENDING', 'AWAITING_CUSTOMER', 'VERIFY_PENDING', 'UNKNOWN', 'MANUAL_REVIEW_REQUIRED'));
