-- Phase 20 (PAY-HIGH-08): Distinguish local-log acknowledgment from external broker publication and retryable failures
ALTER TYPE "PaymentOutboxStatus" ADD VALUE IF NOT EXISTS 'LOCAL_LOG_ACKNOWLEDGED';
ALTER TYPE "PaymentOutboxStatus" ADD VALUE IF NOT EXISTS 'RETRYABLE_FAILURE';

ALTER TABLE "payment_outbox_events"
  ADD COLUMN IF NOT EXISTS "deliverySink" TEXT;
