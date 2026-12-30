-- Expand migration: additive enums, columns, tables, and safe state-aware backfill.
-- Note: PostgreSQL requires ALTER TYPE ... ADD VALUE to commit before referencing
-- new enum values in CHECK constraints or DML; therefore EXCESS_SETTLED constraints
-- and the payments_order_key contract step live in the immediate follow-up migration.

-- 1. Create new enum types
CREATE TYPE "OrderCancellationCategory" AS ENUM ('BRANCH_REJECTED', 'CUSTOMER_REQUESTED', 'OPERATIONAL_FAILURE', 'SYSTEM_EXPIRED');

CREATE TYPE "PaymentInitiationStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED', 'REQUIRES_RECONCILIATION');

CREATE TYPE "PaymentCallbackInboxStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED_RETRYABLE');

CREATE TYPE "PaymentSettlementRecoveryStatus" AS ENUM ('PENDING_APPLY', 'APPLIED', 'MANUAL_REVIEW_REQUIRED');

-- 2. Extend existing enum types (committed at end of this migration)
ALTER TYPE "PaymentAttemptStatus" ADD VALUE IF NOT EXISTS 'EXCESS_SETTLED';
ALTER TYPE "RefundSourceType" ADD VALUE IF NOT EXISTS 'CANCELLED_ORDER_SETTLEMENT';
ALTER TYPE "RefundSourceType" ADD VALUE IF NOT EXISTS 'EXCESS_PAYMENT';

-- 3. Order cancellation classification column (nullable for historical LEGACY_UNCLASSIFIED rows)
ALTER TABLE "orders"
  ADD COLUMN "cancellationCategory" "OrderCancellationCategory";

-- 4. Relax legacy Payment idempotency columns during transition onto payment_initiation_idempotency
ALTER TABLE "payments"
  ALTER COLUMN "idempotencyKey" DROP NOT NULL,
  ALTER COLUMN "requestFingerprint" DROP NOT NULL;

-- 5. Create payment_initiation_idempotency (durable multi-attempt operation ledger; never purged destructively)
CREATE TABLE "payment_initiation_idempotency" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,
    "fingerprintVersion" INTEGER NOT NULL DEFAULT 2,
    "status" "PaymentInitiationStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "finalAttemptId" TEXT,
    "lastOutcomeCode" TEXT,
    "leaseOwner" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "replayExpiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "payment_initiation_idempotency_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_init_idem_org_key" ON "payment_initiation_idempotency"("organizationId", "idempotencyKey");
CREATE INDEX "payment_initiation_idempotency_paymentId_createdAt_idx" ON "payment_initiation_idempotency"("paymentId", "createdAt" DESC);
CREATE INDEX "payment_initiation_idempotency_status_leaseExpiresAt_idx" ON "payment_initiation_idempotency"("status", "leaseExpiresAt");
CREATE INDEX "payment_initiation_idempotency_replayExpiresAt_idx" ON "payment_initiation_idempotency"("replayExpiresAt");

ALTER TABLE "payment_initiation_idempotency"
  ADD CONSTRAINT "payment_initiation_idempotency_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Extend payment_attempts with initiation operation attribution & Bucket 2 excess refund total
ALTER TABLE "payment_attempts"
  ADD COLUMN "initiationId" TEXT,
  ADD COLUMN "refundedAmountInToman" BIGINT NOT NULL DEFAULT 0;

CREATE INDEX "payment_attempts_initiationId_attemptNumber_idx" ON "payment_attempts"("initiationId", "attemptNumber");

ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_initiationId_fkey"
  FOREIGN KEY ("initiationId") REFERENCES "payment_initiation_idempotency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_refunded_bounds_chk"
  CHECK ("refundedAmountInToman" >= 0 AND "refundedAmountInToman" <= "amountInToman");

-- 7. Upgrade payment_callback_inbox with durable processing lifecycle
ALTER TABLE "payment_callback_inbox"
  ADD COLUMN "status" "PaymentCallbackInboxStatus" NOT NULL DEFAULT 'RECEIVED',
  ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "lastErrorCode" TEXT,
  ADD COLUMN "processedAt" TIMESTAMP(3),
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Mark pre-existing inbox entries for already-settled payments as PROCESSED
UPDATE "payment_callback_inbox" inbox
SET "status" = 'PROCESSED',
    "processedAt" = inbox."receivedAt",
    "updatedAt" = inbox."receivedAt"
WHERE EXISTS (
  SELECT 1 FROM "payment_attempts" a
  JOIN "payments" p ON p."id" = a."paymentId"
  WHERE a."id" = inbox."paymentAttemptId"
    AND p."status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')
);

CREATE INDEX "payment_callback_inbox_status_updatedAt_idx" ON "payment_callback_inbox"("status", "updatedAt");

-- 8. Durable recovery ledger for verified provider settlements if Phase 3 commit or refund creation fails
CREATE TABLE "payment_settlement_recoveries" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "merchantAccountId" TEXT NOT NULL,
    "providerTransactionId" TEXT NOT NULL,
    "providerReference" TEXT,
    "verifiedAmountInToman" BIGINT NOT NULL,
    "verifiedCurrency" "PaymentCurrency" NOT NULL DEFAULT 'TOMAN',
    "verifiedAt" TIMESTAMP(3) NOT NULL,
    "actorType" "PaymentActorType" NOT NULL,
    "actorUserId" TEXT,
    "status" "PaymentSettlementRecoveryStatus" NOT NULL DEFAULT 'PENDING_APPLY',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "failureCode" TEXT,
    "failureMessage" TEXT,
    "appliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_settlement_recoveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_settlement_recoveries_attemptId_key" ON "payment_settlement_recoveries"("attemptId");
CREATE INDEX "payment_settlement_recoveries_status_nextRetryAt_createdAt_idx" ON "payment_settlement_recoveries"("status", "nextRetryAt", "createdAt");
CREATE INDEX "payment_settlement_recoveries_paymentId_idx" ON "payment_settlement_recoveries"("paymentId");

ALTER TABLE "payment_settlement_recoveries"
  ADD CONSTRAINT "payment_settlement_recoveries_attemptId_fkey"
  FOREIGN KEY ("attemptId") REFERENCES "payment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 9. State-aware safe legacy backfill for payment_initiation_idempotency
-- Does NOT blindly mark all legacy records as COMPLETED, and attributes ONLY provably initial attemptNumber = 1.
INSERT INTO "payment_initiation_idempotency" (
    "id",
    "organizationId",
    "orderId",
    "customerId",
    "paymentId",
    "idempotencyKey",
    "requestFingerprint",
    "fingerprintVersion",
    "status",
    "finalAttemptId",
    "lastOutcomeCode",
    "leaseOwner",
    "leaseExpiresAt",
    "completedAt",
    "replayExpiresAt",
    "createdAt",
    "updatedAt",
    "version"
)
SELECT
    p."id",
    p."organizationId",
    p."orderId",
    p."customerId",
    p."id",
    p."idempotencyKey",
    COALESCE(p."requestFingerprint", ''),
    1,
    CASE
        WHEN p."status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED')
             AND NOT EXISTS (
                 SELECT 1 FROM "payment_attempts" a
                 WHERE a."paymentId" = p."id"
                   AND a."attemptNumber" = 1
                   AND a."status" <> 'SUCCEEDED'
             )
            THEN 'COMPLETED'::"PaymentInitiationStatus"
        WHEN EXISTS (
            SELECT 1 FROM "payment_attempts" a
            WHERE a."paymentId" = p."id"
              AND a."attemptNumber" = 1
              AND a."status" IN ('UNKNOWN', 'INITIATION_PENDING', 'VERIFY_PENDING')
        ) OR p."status" = 'REQUIRES_RECONCILIATION'
            THEN 'REQUIRES_RECONCILIATION'::"PaymentInitiationStatus"
        WHEN EXISTS (
            SELECT 1 FROM "payment_attempts" a
            WHERE a."paymentId" = p."id"
              AND a."attemptNumber" = 1
              AND a."status" = 'CREATED'
        )
            THEN 'IN_PROGRESS'::"PaymentInitiationStatus"
        WHEN EXISTS (
            SELECT 1 FROM "payment_attempts" a
            WHERE a."paymentId" = p."id"
              AND a."attemptNumber" = 1
              AND a."status" IN ('AWAITING_CUSTOMER', 'SUCCEEDED')
        )
            THEN 'COMPLETED'::"PaymentInitiationStatus"
        ELSE 'FAILED'::"PaymentInitiationStatus"
    END,
    (
        SELECT a."id"
        FROM "payment_attempts" a
        WHERE a."paymentId" = p."id"
          AND a."attemptNumber" = 1
        LIMIT 1
    ),
    CASE
        WHEN EXISTS (
            SELECT 1 FROM "payment_attempts" a
            WHERE a."paymentId" = p."id" AND a."attemptNumber" = 1 AND a."status" = 'SUCCEEDED'
        ) THEN 'LEGACY_SETTLED'
        WHEN EXISTS (
            SELECT 1 FROM "payment_attempts" a
            WHERE a."paymentId" = p."id" AND a."attemptNumber" = 1 AND a."status" = 'AWAITING_CUSTOMER'
        ) THEN 'AWAITING_CUSTOMER'
        ELSE 'LEGACY_CLASSIFIED'
    END,
    NULL,
    NULL,
    CASE
        WHEN EXISTS (
            SELECT 1 FROM "payment_attempts" a
            WHERE a."paymentId" = p."id"
              AND a."attemptNumber" = 1
              AND a."status" IN ('AWAITING_CUSTOMER', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED')
        )
            THEN COALESCE(p."succeededAt", p."updatedAt")
        ELSE NULL
    END,
    -- Initial legacy replay eligibility aligns with existing creation + 90 days; record itself stays permanently for audit/FK integrity
    p."createdAt" + INTERVAL '90 days',
    p."createdAt",
    p."updatedAt",
    1
FROM "payments" p
WHERE p."idempotencyKey" IS NOT NULL
ON CONFLICT DO NOTHING;

-- Link ONLY attemptNumber = 1 where attributable to the legacy Payment idempotency key;
-- later retry/fallback attempts remain explicitly legacy/unattributed (initiationId = NULL).
UPDATE "payment_attempts" a
SET "initiationId" = p."id"
FROM "payments" p
WHERE a."paymentId" = p."id"
  AND a."attemptNumber" = 1
  AND a."initiationId" IS NULL
  AND p."idempotencyKey" IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM "payment_initiation_idempotency" idem WHERE idem."id" = p."id"
  );
