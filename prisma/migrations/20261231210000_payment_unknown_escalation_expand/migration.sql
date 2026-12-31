-- Additive expand: add MANUAL_REVIEW_REQUIRED to PaymentAttemptStatus and escalation audit columns.
ALTER TYPE "PaymentAttemptStatus" ADD VALUE IF NOT EXISTS 'MANUAL_REVIEW_REQUIRED';

ALTER TABLE "payment_attempts"
  ADD COLUMN IF NOT EXISTS "manualReviewRequiredAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "escalationReason" TEXT;

CREATE INDEX IF NOT EXISTS "payment_attempts_status_manualReviewRequiredAt_idx"
  ON "payment_attempts"("status", "manualReviewRequiredAt");
