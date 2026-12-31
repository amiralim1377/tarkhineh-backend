-- Enforce global exclusivity of MerchantAccount.credentialSecretRef so no two
-- organizations can register or share the same credential reference.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "merchant_accounts"
    GROUP BY "credentialSecretRef"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot enforce merchant_accounts_credential_secret_ref_key: duplicate credentialSecretRef values exist across MerchantAccount rows.';
  END IF;
END $$;

CREATE UNIQUE INDEX "merchant_accounts_credential_secret_ref_key"
  ON "merchant_accounts"("credentialSecretRef");
