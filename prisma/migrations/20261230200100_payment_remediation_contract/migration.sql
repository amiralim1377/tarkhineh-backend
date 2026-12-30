-- Contract migration: Option A unconditional UNIQUE("orderId") + EXCESS_SETTLED CHECK constraint.
-- Runs in a separate transaction after 20261230200000_payment_remediation_expand committed new enum values.

-- Preflight safety guard: refuse to silently drop or merge duplicate Order payments.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "payments"
    GROUP BY "orderId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce payments_order_key: duplicate Payment rows exist for at least one orderId. Resolve duplicate rows explicitly before continuing.';
  END IF;
END $$;

DROP INDEX IF EXISTS "payments_active_order_key";
DROP INDEX IF EXISTS "payments_org_idempotency_key";

CREATE UNIQUE INDEX "payments_order_key" ON "payments"("orderId");

ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_excess_refunded_only_chk"
  CHECK ("refundedAmountInToman" = 0 OR "status" = 'EXCESS_SETTLED');
