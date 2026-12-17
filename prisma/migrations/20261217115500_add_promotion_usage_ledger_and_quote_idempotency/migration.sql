-- CreateEnum
CREATE TYPE "PricingCompensationStatus" AS ENUM ('PENDING', 'RESOLVED', 'FAILED');

-- CreateEnum
CREATE TYPE "PromotionUsageActivationChannel" AS ENUM ('AUTOMATIC', 'COUPON');

-- AlterTable: preserve existing reservation keys without data loss
ALTER TABLE "PriceQuote" RENAME COLUMN "couponUsageReservationKey" TO "usageReservationKey";

ALTER TABLE "PriceQuote"
ADD COLUMN "idempotencyKey" TEXT,
ADD COLUMN "requestFingerprint" TEXT;

-- CreateTable
CREATE TABLE "PricingUsageCompensation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "reservationKey" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "originalErrorCode" TEXT,
    "lastErrorMessage" TEXT,
    "status" "PricingCompensationStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextRetryAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingUsageCompensation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionUsage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "activationChannel" "PromotionUsageActivationChannel" NOT NULL,
    "couponId" TEXT,
    "customerId" TEXT,
    "reservationKey" TEXT NOT NULL,
    "referenceType" TEXT NOT NULL,
    "referenceId" TEXT,
    "status" "PromotionCouponUsageStatus" NOT NULL,
    "reservedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "releaseReason" TEXT,
    "discountAmountInToman" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromotionUsage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PromotionUsage_promotionId_reservationKey_key" ON "PromotionUsage"("promotionId", "reservationKey");

-- Backfill missing EXPIRED timestamps on historical CouponUsage rows
UPDATE "CouponUsage"
SET
  "releasedAt" = COALESCE("releasedAt", "updatedAt"),
  "releaseReason" = COALESCE("releaseReason", 'RESERVATION_EXPIRED')
WHERE "status" = 'EXPIRED';

-- Backfill PromotionUsage from existing CouponUsage ledger without duplicates
INSERT INTO "PromotionUsage" (
  "id",
  "organizationId",
  "promotionId",
  "branchId",
  "activationChannel",
  "couponId",
  "customerId",
  "reservationKey",
  "referenceType",
  "referenceId",
  "status",
  "reservedAt",
  "expiresAt",
  "redeemedAt",
  "releasedAt",
  "releaseReason",
  "discountAmountInToman",
  "createdAt",
  "updatedAt"
)
SELECT
  "id",
  "organizationId",
  "promotionId",
  "branchId",
  'COUPON'::"PromotionUsageActivationChannel",
  "couponId",
  "customerId",
  "reservationKey",
  "referenceType",
  "referenceId",
  "status",
  "reservedAt",
  "expiresAt",
  "redeemedAt",
  "releasedAt",
  "releaseReason",
  "discountAmountInToman",
  "createdAt",
  "updatedAt"
FROM "CouponUsage"
ON CONFLICT ("promotionId", "reservationKey") DO NOTHING;

-- Reconcile Coupon and Promotion counters against their authoritative ledgers
UPDATE "Coupon" c
SET
  "reservedCount" = COALESCE(s.reserved_cnt, 0),
  "redeemedCount" = COALESCE(s.redeemed_cnt, 0)
FROM (
  SELECT
    "couponId",
    COUNT(*) FILTER (WHERE "status" = 'RESERVED')::INTEGER AS reserved_cnt,
    COUNT(*) FILTER (WHERE "status" = 'REDEEMED')::INTEGER AS redeemed_cnt
  FROM "CouponUsage"
  GROUP BY "couponId"
) s
WHERE c."id" = s."couponId";

UPDATE "Promotion" p
SET
  "reservedCount" = COALESCE(s.reserved_cnt, 0),
  "redeemedCount" = COALESCE(s.redeemed_cnt, 0)
FROM (
  SELECT
    "promotionId",
    COUNT(*) FILTER (WHERE "status" = 'RESERVED')::INTEGER AS reserved_cnt,
    COUNT(*) FILTER (WHERE "status" = 'REDEEMED')::INTEGER AS redeemed_cnt
  FROM "PromotionUsage"
  GROUP BY "promotionId"
) s
WHERE p."id" = s."promotionId";

-- CreateIndex
CREATE UNIQUE INDEX "PricingUsageCompensation_reservationKey_key" ON "PricingUsageCompensation"("reservationKey");

-- CreateIndex
CREATE INDEX "PricingUsageCompensation_status_nextRetryAt_idx" ON "PricingUsageCompensation"("status", "nextRetryAt");

-- CreateIndex
CREATE INDEX "PricingUsageCompensation_organizationId_createdAt_idx" ON "PricingUsageCompensation"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "PromotionUsage_organizationId_reservationKey_idx" ON "PromotionUsage"("organizationId", "reservationKey");

-- CreateIndex
CREATE INDEX "PromotionUsage_organizationId_promotionId_status_idx" ON "PromotionUsage"("organizationId", "promotionId", "status");

-- CreateIndex
CREATE INDEX "PromotionUsage_organizationId_promotionId_status_expiresAt_idx" ON "PromotionUsage"("organizationId", "promotionId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "PromotionUsage_organizationId_promotionId_customerId_status_idx" ON "PromotionUsage"("organizationId", "promotionId", "customerId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "PromotionUsage_status_expiresAt_idx" ON "PromotionUsage"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "PromotionUsage_promotionId_reservedAt_id_idx" ON "PromotionUsage"("promotionId", "reservedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionUsage_id_organizationId_key" ON "PromotionUsage"("id", "organizationId");

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_couponId_status_expiresAt_idx" ON "CouponUsage"("organizationId", "couponId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_couponId_customerId_status_expir_idx" ON "CouponUsage"("organizationId", "couponId", "customerId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "PriceQuote_usageReservationKey_idx" ON "PriceQuote"("usageReservationKey");

-- CreateIndex
CREATE UNIQUE INDEX "PriceQuote_requestedByUserId_idempotencyKey_key" ON "PriceQuote"("requestedByUserId", "idempotencyKey") WHERE ("requestedByUserId" IS NOT NULL AND "idempotencyKey" IS NOT NULL);

-- AddForeignKey
ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_promotionId_organizationId_fkey" FOREIGN KEY ("promotionId", "organizationId") REFERENCES "Promotion"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_couponId_organizationId_fkey" FOREIGN KEY ("couponId", "organizationId") REFERENCES "Coupon"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CheckConstraints
ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_idempotency_fingerprint_check" CHECK (
  ("idempotencyKey" IS NULL AND "requestFingerprint" IS NULL)
  OR ("idempotencyKey" IS NOT NULL AND "requestFingerprint" IS NOT NULL)
);

ALTER TABLE "PricingUsageCompensation" ADD CONSTRAINT "PricingUsageCompensation_bounds_check" CHECK (
  "attempts" >= 0
  AND ("status" <> 'RESOLVED' OR "resolvedAt" IS NOT NULL)
);

ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_channel_coupon_consistency_check" CHECK (
  ("activationChannel" = 'AUTOMATIC' AND "couponId" IS NULL)
  OR ("activationChannel" = 'COUPON' AND "couponId" IS NOT NULL)
);

ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_bounds_check" CHECK (
  "reservedAt" < "expiresAt"
  AND ("discountAmountInToman" IS NULL OR "discountAmountInToman" >= 0)
);

ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_status_timestamps_check" CHECK (
  ("status" <> 'REDEEMED' OR "redeemedAt" IS NOT NULL)
  AND ("status" <> 'RELEASED' OR "releasedAt" IS NOT NULL)
  AND ("status" <> 'EXPIRED' OR "releasedAt" IS NOT NULL)
);

ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_expires_bounds_check" CHECK (
  "reservedAt" < "expiresAt"
);

ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_status_timestamps_check" CHECK (
  ("status" <> 'REDEEMED' OR "redeemedAt" IS NOT NULL)
  AND ("status" <> 'RELEASED' OR "releasedAt" IS NOT NULL)
  AND ("status" <> 'EXPIRED' OR "releasedAt" IS NOT NULL)
);
