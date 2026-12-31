-- Additive version-aware credential identity columns on MerchantAccount, PaymentAttempt, and Refund (PAY-HIGH-06 / OPEN-10).
ALTER TABLE "merchant_accounts"
  ADD COLUMN IF NOT EXISTS "activeCredentialVersion" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "payment_attempts"
  ADD COLUMN IF NOT EXISTS "credentialSecretRef" TEXT,
  ADD COLUMN IF NOT EXISTS "credentialVersion" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "refunds"
  ADD COLUMN IF NOT EXISTS "credentialSecretRef" TEXT,
  ADD COLUMN IF NOT EXISTS "credentialVersion" INTEGER NOT NULL DEFAULT 1;

-- Backfill historical attempts & refunds with their originating MerchantAccount credentialSecretRef.
UPDATE "payment_attempts" AS pa
SET "credentialSecretRef" = ma."credentialSecretRef",
    "credentialVersion" = COALESCE(pa."credentialVersion", 1)
FROM "merchant_accounts" AS ma
WHERE pa."merchantAccountId" = ma."id"
  AND pa."credentialSecretRef" IS NULL;

UPDATE "refunds" AS r
SET "credentialSecretRef" = COALESCE(pa."credentialSecretRef", ma."credentialSecretRef"),
    "credentialVersion" = COALESCE(pa."credentialVersion", COALESCE(r."credentialVersion", 1))
FROM "payment_attempts" AS pa
LEFT JOIN "merchant_accounts" AS ma ON ma."id" = pa."merchantAccountId"
WHERE r."paymentAttemptId" = pa."id"
  AND r."credentialSecretRef" IS NULL;
