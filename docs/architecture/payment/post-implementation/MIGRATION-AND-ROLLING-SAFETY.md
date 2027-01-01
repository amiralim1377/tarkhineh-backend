# Payment Context Migration & Rolling Deployment Safety Guide

## Verified Migration Baseline
- All 40 Prisma PostgreSQL migrations through `20270101142100_payment_history_delete_restrict` were verified sequentially from an empty disposable database (`npx prisma migrate deploy` + `npx prisma migrate status`).
- Financial tables are protected at the SQL level by both value/status `CHECK` constraints (`20270101142000_payment_financial_check_constraints`) and `ON DELETE RESTRICT` referential integrity on financial history (`20270101142100_payment_history_delete_restrict`).

## Expand → Deploy → Backfill → Validate → Contract Playbook

| Phase | Action | Old App + New Schema Compatibility | Notes & Dirty-Data Guard |
|---|---|---|---|
| **1. Expand DDL** | Add new enum values (`LOCAL_LOG_ACKNOWLEDGED`, `RETRYABLE_FAILURE`), nullable columns (`deliverySink`, `credentialVersion`, `manualReviewRequiredAt`, `escalationReason`), and additive indexes/tables (`20261230200000`, `20261231210000`, `20261231220000`, `20270101140500`). | Compatible if old code ignores new columns/enums or reads/writes backward-compatible columns. | PostgreSQL enum `ADD VALUE` must commit in an expand migration before any `CHECK` constraint or DML references the new literal (`20261230200100`, `20261231210100`). |
| **2. Backfill / Pre-Flight Audit** | Run read-only SQL dirty-data detection queries (see below). Resolve duplicates manually or via explicit incident script; **never silently merge financial records**. | Read-only checks impose minimal locks; repairs happen before unique/check contract DDL. | Migrations `20261230200100` (`payments_order_key`) and `20261231201000` (`merchant_accounts_credential_secret_ref_key`) execute `DO $$ ... RAISE EXCEPTION` guards and fail fast if duplicates exist. |
| **3. Deploy Application** | Roll out application binaries writing new schema invariants (`refundedAmountInToman`, `succeededAt`, `LOCAL_LOG_ACKNOWLEDGED`, `credentialVersion`). | Drain or stop old writer instances before applying restrictive contract DDL. | Dual-instance concurrency is protected by PostgreSQL `FOR UPDATE`, `SKIP LOCKED`, partial unique indexes, and optimistic `version`. |
| **4. Validate & Contract DDL** | Apply restrictive `UNIQUE`, `CHECK`, and `ON DELETE RESTRICT` DDL (`20261230200100`, `20261231201000`, `20270101142000`, `20270101142100`). | Application instances must already enforce financial invariants before contract DDL runs. | `ON DELETE RESTRICT` replaces `ON DELETE CASCADE` on `payment_attempts`, `payment_status_history`, `refund_status_history`, `payment_initiation_idempotency`, and `payment_settlement_recoveries`. |

## Mandatory Pre-Flight Dirty-Data Checks Before Production Contract Rollout

```sql
-- 1. Duplicate Payment rows for a single orderId (blocks 20261230200100)
SELECT "orderId", COUNT(*) FROM "payments" GROUP BY "orderId" HAVING COUNT(*) > 1;

-- 2. Duplicate credentialSecretRef across organizations (blocks 20261231201000)
SELECT "credentialSecretRef", COUNT(*) FROM "merchant_accounts" GROUP BY "credentialSecretRef" HAVING COUNT(*) > 1;

-- 3. Inconsistent Payment or Refund financial amounts (blocks 20270101142000)
SELECT "id", "orderPayableAmountInToman", "gatewayFeeAmountInToman", "payableAmountInToman", "refundedAmountInToman", "status"
FROM "payments"
WHERE "orderPayableAmountInToman" <= 0
   OR "gatewayFeeAmountInToman" < 0
   OR "payableAmountInToman" <> ("orderPayableAmountInToman" + "gatewayFeeAmountInToman")
   OR "refundedAmountInToman" < 0
   OR "refundedAmountInToman" > "payableAmountInToman"
   OR ("status" IN ('SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED') AND "succeededAt" IS NULL);

SELECT "id", "amountInToman", "status", "completedAt", "approvedAt"
FROM "refunds"
WHERE "amountInToman" <= 0
   OR ("status" IN ('SUCCEEDED', 'REJECTED', 'CANCELLED', 'FAILED') AND "completedAt" IS NULL)
   OR ("status" = 'APPROVED' AND "approvedAt" IS NULL);
```

## Rollback Limitations (Honest Assessment)
- **Non-destructive additive columns & enum values:** PostgreSQL does not support `ALTER TYPE ... DROP VALUE` cleanly without rebuilding the enum type. Rolling back the application requires keeping additive columns/enum literals inert in the DB rather than stripping enum values.
- **Unique & CHECK constraints:** Dropping a `CHECK` constraint or reverting `ON DELETE RESTRICT` to `CASCADE` in an emergency is fast metadata DDL, **except** if live traffic has already diverged or rows rely on newly added columns (`credentialVersion`). Always perform a logical PostgreSQL backup/snapshot before running contract migrations.
- **Failed Migration Recovery:** If a `DO $$` pre-flight check aborts a contract migration, no DDL inside that migration commits; inspect offending rows, resolve financial provenance explicitly, mark or rerun `prisma migrate deploy`, and never use `prisma migrate resolve --applied` on a partially executed script without verifying `\d+` constraint state.
