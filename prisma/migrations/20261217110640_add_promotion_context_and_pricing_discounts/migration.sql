-- CreateEnum
CREATE TYPE "PromotionOwnerType" AS ENUM ('ORGANIZATION', 'BRANCH');

-- CreateEnum
CREATE TYPE "PromotionExecutionScopeType" AS ENUM ('ALL_ORGANIZATION_BRANCHES', 'SELECTED_BRANCHES');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ENABLED', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PromotionStatus" AS ENUM ('DRAFT', 'ENABLED', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CouponStatus" AS ENUM ('ENABLED', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PromotionCouponUsageStatus" AS ENUM ('RESERVED', 'REDEEMED', 'RELEASED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PromotionActivationMode" AS ENUM ('AUTOMATIC', 'COUPON', 'AUTOMATIC_AND_COUPON');

-- CreateEnum
CREATE TYPE "PromotionDiscountTargetType" AS ENUM ('PRODUCT', 'CATEGORY', 'ORDER');

-- CreateEnum
CREATE TYPE "PromotionDiscountTargetReferenceType" AS ENUM ('MENU_ITEM', 'BRANCH_MENU_ITEM', 'MENU_CATEGORY', 'BRANCH_MENU_CATEGORY');

-- CreateEnum
CREATE TYPE "PromotionDiscountEffectType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- CreateEnum
CREATE TYPE "PromotionFixedDiscountApplicationBasis" AS ENUM ('PER_ELIGIBLE_UNIT', 'ONCE_PER_ELIGIBLE_LINE', 'ONCE_PER_ORDER');

-- CreateEnum
CREATE TYPE "PromotionStackingMode" AS ENUM ('COMBINABLE', 'EXCLUSIVE', 'EXCLUSIVE_IN_GROUP');

-- AlterTable
ALTER TABLE "PriceQuote" ADD COLUMN     "couponUsageReservationKey" TEXT,
ADD COLUMN     "discountedItemsSubtotalInToman" BIGINT,
ADD COLUMN     "discountsTotalInToman" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "lineDiscountsTotalInToman" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "orderDiscountsTotalInToman" BIGINT NOT NULL DEFAULT 0;

UPDATE "PriceQuote"
SET "discountedItemsSubtotalInToman" = "itemsSubtotalInToman"
WHERE "discountedItemsSubtotalInToman" IS NULL;

ALTER TABLE "PriceQuote"
ALTER COLUMN "discountedItemsSubtotalInToman" SET NOT NULL;

-- AlterTable
ALTER TABLE "PriceQuoteLine" ADD COLUMN     "discountedLineTotalInToman" BIGINT,
ADD COLUMN     "lineDiscountTotalInToman" BIGINT,
ADD COLUMN     "orderDiscountAllocatedInToman" BIGINT,
ADD COLUMN     "totalDiscountInToman" BIGINT;

UPDATE "PriceQuoteLine"
SET
  "lineDiscountTotalInToman" = 0,
  "orderDiscountAllocatedInToman" = 0,
  "totalDiscountInToman" = 0,
  "discountedLineTotalInToman" = "lineTotalInToman"
WHERE "lineTotalInToman" IS NOT NULL;

-- CreateTable
CREATE TABLE "PriceQuoteAppliedPromotion" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "promotionName" TEXT NOT NULL,
    "promotionVersion" INTEGER NOT NULL,
    "campaignId" TEXT,
    "campaignName" TEXT,
    "activationSource" TEXT NOT NULL,
    "couponId" TEXT,
    "couponCode" TEXT,
    "targetType" TEXT NOT NULL,
    "effectType" TEXT NOT NULL,
    "percentageBps" INTEGER,
    "fixedAmountInToman" BIGINT,
    "applicationBasis" TEXT,
    "maxDiscountAmountInToman" BIGINT,
    "priority" INTEGER NOT NULL,
    "stackingMode" TEXT NOT NULL,
    "exclusivityGroup" TEXT,
    "discountAmountInToman" BIGINT NOT NULL,
    "applicationOrder" INTEGER NOT NULL,

    CONSTRAINT "PriceQuoteAppliedPromotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceQuotePromotionLineAllocation" (
    "id" TEXT NOT NULL,
    "appliedPromotionId" TEXT NOT NULL,
    "quoteLineId" TEXT NOT NULL,
    "branchMenuItemId" TEXT NOT NULL,
    "allocatedDiscountInToman" BIGINT NOT NULL,
    "allocationOrder" INTEGER NOT NULL,

    CONSTRAINT "PriceQuotePromotionLineAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "ownerType" "PromotionOwnerType" NOT NULL,
    "ownerBranchId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scopeType" "PromotionExecutionScopeType" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignBranchScope" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,

    CONSTRAINT "CampaignBranchScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promotion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "ownerType" "PromotionOwnerType" NOT NULL,
    "ownerBranchId" TEXT,
    "campaignId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scopeType" "PromotionExecutionScopeType" NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "PromotionStatus" NOT NULL DEFAULT 'DRAFT',
    "activationMode" "PromotionActivationMode" NOT NULL,
    "targetType" "PromotionDiscountTargetType" NOT NULL,
    "effectType" "PromotionDiscountEffectType" NOT NULL,
    "percentageBps" INTEGER,
    "fixedAmountInToman" BIGINT,
    "applicationBasis" "PromotionFixedDiscountApplicationBasis",
    "maxDiscountAmountInToman" BIGINT,
    "minOrderSubtotalInToman" BIGINT,
    "minEligibleQuantity" INTEGER,
    "allowedFulfillmentTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "priority" INTEGER NOT NULL DEFAULT 100,
    "stackingMode" "PromotionStackingMode" NOT NULL,
    "exclusivityGroup" TEXT,
    "maxTotalApplications" INTEGER,
    "maxApplicationsPerCustomer" INTEGER,
    "reservedCount" INTEGER NOT NULL DEFAULT 0,
    "redeemedCount" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionBranchScope" (
    "id" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,

    CONSTRAINT "PromotionBranchScope_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionTarget" (
    "id" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "referenceType" "PromotionDiscountTargetReferenceType" NOT NULL,
    "referenceId" TEXT NOT NULL,

    CONSTRAINT "PromotionTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "ownerType" "PromotionOwnerType" NOT NULL,
    "ownerBranchId" TEXT,
    "branchId" TEXT,
    "code" TEXT NOT NULL,
    "status" "CouponStatus" NOT NULL DEFAULT 'ENABLED',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "maxTotalUses" INTEGER,
    "maxUsesPerCustomer" INTEGER,
    "reservedCount" INTEGER NOT NULL DEFAULT 0,
    "redeemedCount" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CouponUsage" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "promotionId" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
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

    CONSTRAINT "CouponUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceQuoteAppliedPromotion_quoteId_applicationOrder_idx" ON "PriceQuoteAppliedPromotion"("quoteId", "applicationOrder");

-- CreateIndex
CREATE INDEX "PriceQuoteAppliedPromotion_promotionId_idx" ON "PriceQuoteAppliedPromotion"("promotionId");

-- CreateIndex
CREATE INDEX "PriceQuoteAppliedPromotion_couponId_idx" ON "PriceQuoteAppliedPromotion"("couponId");

-- CreateIndex
CREATE INDEX "PriceQuoteAppliedPromotion_campaignId_idx" ON "PriceQuoteAppliedPromotion"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "PriceQuoteAppliedPromotion_quoteId_promotionId_key" ON "PriceQuoteAppliedPromotion"("quoteId", "promotionId");

-- CreateIndex
CREATE INDEX "PriceQuotePromotionLineAllocation_quoteLineId_idx" ON "PriceQuotePromotionLineAllocation"("quoteLineId");

-- CreateIndex
CREATE UNIQUE INDEX "PriceQuotePromotionLineAllocation_appliedPromotionId_quoteL_key" ON "PriceQuotePromotionLineAllocation"("appliedPromotionId", "quoteLineId");

-- CreateIndex
CREATE INDEX "Campaign_organizationId_status_startsAt_endsAt_idx" ON "Campaign"("organizationId", "status", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "Campaign_organizationId_ownerType_ownerBranchId_status_idx" ON "Campaign"("organizationId", "ownerType", "ownerBranchId", "status");

-- CreateIndex
CREATE INDEX "Campaign_organizationId_createdAt_id_idx" ON "Campaign"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_id_organizationId_key" ON "Campaign"("id", "organizationId");

-- CreateIndex
CREATE INDEX "CampaignBranchScope_branchId_campaignId_idx" ON "CampaignBranchScope"("branchId", "campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignBranchScope_campaignId_branchId_key" ON "CampaignBranchScope"("campaignId", "branchId");

-- CreateIndex
CREATE INDEX "Promotion_organizationId_campaignId_status_idx" ON "Promotion"("organizationId", "campaignId", "status");

-- CreateIndex
CREATE INDEX "Promotion_organizationId_status_activationMode_startsAt_end_idx" ON "Promotion"("organizationId", "status", "activationMode", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "Promotion_organizationId_ownerType_ownerBranchId_status_idx" ON "Promotion"("organizationId", "ownerType", "ownerBranchId", "status");

-- CreateIndex
CREATE INDEX "Promotion_organizationId_createdAt_id_idx" ON "Promotion"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Promotion_id_organizationId_key" ON "Promotion"("id", "organizationId");

-- CreateIndex
CREATE INDEX "PromotionBranchScope_branchId_promotionId_idx" ON "PromotionBranchScope"("branchId", "promotionId");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionBranchScope_promotionId_branchId_key" ON "PromotionBranchScope"("promotionId", "branchId");

-- CreateIndex
CREATE INDEX "PromotionTarget_referenceType_referenceId_idx" ON "PromotionTarget"("referenceType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionTarget_promotionId_referenceType_referenceId_key" ON "PromotionTarget"("promotionId", "referenceType", "referenceId");

-- CreateIndex
CREATE INDEX "Coupon_organizationId_promotionId_status_idx" ON "Coupon"("organizationId", "promotionId", "status");

-- CreateIndex
CREATE INDEX "Coupon_organizationId_code_status_idx" ON "Coupon"("organizationId", "code", "status");

-- CreateIndex
CREATE INDEX "Coupon_organizationId_ownerType_ownerBranchId_status_idx" ON "Coupon"("organizationId", "ownerType", "ownerBranchId", "status");

-- CreateIndex
CREATE INDEX "Coupon_organizationId_createdAt_id_idx" ON "Coupon"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_id_organizationId_key" ON "Coupon"("id", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_organizationId_code_key" ON "Coupon"("organizationId", "code") WHERE ("branchId" IS NULL AND "status" <> 'ARCHIVED');

-- CreateIndex
CREATE UNIQUE INDEX "Coupon_organizationId_branchId_code_key" ON "Coupon"("organizationId", "branchId", "code") WHERE ("branchId" IS NOT NULL AND "status" <> 'ARCHIVED');

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_reservationKey_idx" ON "CouponUsage"("organizationId", "reservationKey");

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_couponId_status_idx" ON "CouponUsage"("organizationId", "couponId", "status");

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_promotionId_status_idx" ON "CouponUsage"("organizationId", "promotionId", "status");

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_couponId_customerId_status_idx" ON "CouponUsage"("organizationId", "couponId", "customerId", "status");

-- CreateIndex
CREATE INDEX "CouponUsage_organizationId_promotionId_customerId_status_idx" ON "CouponUsage"("organizationId", "promotionId", "customerId", "status");

-- CreateIndex
CREATE INDEX "CouponUsage_status_expiresAt_idx" ON "CouponUsage"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "CouponUsage_couponId_reservedAt_id_idx" ON "CouponUsage"("couponId", "reservedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "CouponUsage_couponId_reservationKey_key" ON "CouponUsage"("couponId", "reservationKey");

-- AddForeignKey
ALTER TABLE "PriceQuoteAppliedPromotion" ADD CONSTRAINT "PriceQuoteAppliedPromotion_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "PriceQuote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceQuotePromotionLineAllocation" ADD CONSTRAINT "PriceQuotePromotionLineAllocation_appliedPromotionId_fkey" FOREIGN KEY ("appliedPromotionId") REFERENCES "PriceQuoteAppliedPromotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceQuotePromotionLineAllocation" ADD CONSTRAINT "PriceQuotePromotionLineAllocation_quoteLineId_fkey" FOREIGN KEY ("quoteLineId") REFERENCES "PriceQuoteLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignBranchScope" ADD CONSTRAINT "CampaignBranchScope_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_campaignId_organizationId_fkey" FOREIGN KEY ("campaignId", "organizationId") REFERENCES "Campaign"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionBranchScope" ADD CONSTRAINT "PromotionBranchScope_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionTarget" ADD CONSTRAINT "PromotionTarget_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_promotionId_organizationId_fkey" FOREIGN KEY ("promotionId", "organizationId") REFERENCES "Promotion"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_couponId_organizationId_fkey" FOREIGN KEY ("couponId", "organizationId") REFERENCES "Coupon"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Update Pricing CheckConstraints
ALTER TABLE "PriceQuote" DROP CONSTRAINT "PriceQuote_amounts_non_negative_check";
ALTER TABLE "PriceQuote" DROP CONSTRAINT "PriceQuote_final_total_equation_check";

ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_amounts_non_negative_check" CHECK (
  "itemsSubtotalInToman" >= 0
  AND "lineDiscountsTotalInToman" >= 0
  AND "orderDiscountsTotalInToman" >= 0
  AND "discountsTotalInToman" = "lineDiscountsTotalInToman" + "orderDiscountsTotalInToman"
  AND "discountedItemsSubtotalInToman" >= 0
  AND "discountedItemsSubtotalInToman" = "itemsSubtotalInToman" - "discountsTotalInToman"
  AND "chargesTotalInToman" >= 0
  AND "taxableAmountInToman" >= 0
  AND "taxAmountInToman" >= 0
  AND "finalTotalInToman" >= 0
);

ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_final_total_equation_check" CHECK (
  "finalTotalInToman" = "discountedItemsSubtotalInToman" + "chargesTotalInToman" + "taxAmountInToman"
);

ALTER TABLE "PriceQuoteLine" DROP CONSTRAINT "PriceQuoteLine_prices_consistency_check";
ALTER TABLE "PriceQuoteLine" ADD CONSTRAINT "PriceQuoteLine_prices_consistency_check" CHECK (
  (
    "basePriceInToman" IS NULL
    AND "branchOverridePriceInToman" IS NULL
    AND "effectiveUnitPriceInToman" IS NULL
    AND "priceSource" IS NULL
    AND "lineTotalInToman" IS NULL
    AND "lineDiscountTotalInToman" IS NULL
    AND "orderDiscountAllocatedInToman" IS NULL
    AND "totalDiscountInToman" IS NULL
    AND "discountedLineTotalInToman" IS NULL
    AND "isOrderable" = false
    AND "includedInSubtotal" = false
  )
  OR (
    "basePriceInToman" > 0
    AND ("branchOverridePriceInToman" IS NULL OR "branchOverridePriceInToman" > 0)
    AND "effectiveUnitPriceInToman" > 0
    AND "priceSource" IS NOT NULL
    AND "lineTotalInToman" >= 0
    AND "lineDiscountTotalInToman" >= 0
    AND "orderDiscountAllocatedInToman" >= 0
    AND "totalDiscountInToman" = "lineDiscountTotalInToman" + "orderDiscountAllocatedInToman"
    AND "discountedLineTotalInToman" >= 0
    AND "discountedLineTotalInToman" = "lineTotalInToman" - "totalDiscountInToman"
    AND ("includedInSubtotal" = false OR "isOrderable" = true)
  )
);

ALTER TABLE "PriceQuoteAppliedPromotion" ADD CONSTRAINT "PriceQuoteAppliedPromotion_amounts_check" CHECK (
  "discountAmountInToman" >= 0
  AND "applicationOrder" >= 0
  AND ("percentageBps" IS NULL OR ("percentageBps" >= 1 AND "percentageBps" <= 10000))
  AND ("fixedAmountInToman" IS NULL OR "fixedAmountInToman" > 0)
  AND ("maxDiscountAmountInToman" IS NULL OR "maxDiscountAmountInToman" > 0)
);

ALTER TABLE "PriceQuotePromotionLineAllocation" ADD CONSTRAINT "PriceQuotePromotionLineAllocation_amounts_check" CHECK (
  "allocatedDiscountInToman" >= 0
  AND "allocationOrder" >= 0
);

-- Promotion Context CheckConstraints
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_owner_branch_consistency_check" CHECK (
  ("ownerType" = 'ORGANIZATION' AND "ownerBranchId" IS NULL)
  OR ("ownerType" = 'BRANCH' AND "ownerBranchId" IS NOT NULL)
);
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_scope_owner_consistency_check" CHECK (
  ("ownerType" = 'ORGANIZATION')
  OR ("ownerType" = 'BRANCH' AND "scopeType" = 'SELECTED_BRANCHES')
);
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_schedule_check" CHECK ("startsAt" < "endsAt");
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_version_positive_check" CHECK ("version" >= 1);
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_timestamps_check" CHECK ("createdAt" <= "updatedAt");

ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_owner_branch_consistency_check" CHECK (
  ("ownerType" = 'ORGANIZATION' AND "ownerBranchId" IS NULL)
  OR ("ownerType" = 'BRANCH' AND "ownerBranchId" IS NOT NULL)
);
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_scope_owner_consistency_check" CHECK (
  ("ownerType" = 'ORGANIZATION')
  OR ("ownerType" = 'BRANCH' AND "scopeType" = 'SELECTED_BRANCHES')
);
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_schedule_check" CHECK ("startsAt" < "endsAt");
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_effect_values_check" CHECK (
  (
    "effectType" = 'PERCENTAGE'
    AND "percentageBps" IS NOT NULL
    AND "percentageBps" >= 1
    AND "percentageBps" <= 10000
    AND "fixedAmountInToman" IS NULL
    AND "applicationBasis" IS NULL
  )
  OR (
    "effectType" = 'FIXED_AMOUNT'
    AND "percentageBps" IS NULL
    AND "fixedAmountInToman" IS NOT NULL
    AND "fixedAmountInToman" > 0
    AND "applicationBasis" IS NOT NULL
  )
);
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_positive_limits_check" CHECK (
  ("maxDiscountAmountInToman" IS NULL OR "maxDiscountAmountInToman" > 0)
  AND ("minOrderSubtotalInToman" IS NULL OR "minOrderSubtotalInToman" > 0)
  AND ("minEligibleQuantity" IS NULL OR "minEligibleQuantity" > 0)
  AND ("maxTotalApplications" IS NULL OR "maxTotalApplications" > 0)
  AND ("maxApplicationsPerCustomer" IS NULL OR "maxApplicationsPerCustomer" > 0)
  AND ("priority" >= 0 AND "priority" <= 100000)
);
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_usage_counters_check" CHECK (
  "reservedCount" >= 0
  AND "redeemedCount" >= 0
  AND ("maxTotalApplications" IS NULL OR ("reservedCount" + "redeemedCount") <= "maxTotalApplications")
);
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_version_positive_check" CHECK ("version" >= 1);
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_timestamps_check" CHECK ("createdAt" <= "updatedAt");

ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_owner_branch_consistency_check" CHECK (
  ("ownerType" = 'ORGANIZATION' AND "ownerBranchId" IS NULL)
  OR ("ownerType" = 'BRANCH' AND "ownerBranchId" IS NOT NULL AND "branchId" = "ownerBranchId")
);
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_schedule_check" CHECK (
  ("startsAt" IS NULL AND "endsAt" IS NULL)
  OR ("startsAt" IS NOT NULL AND "endsAt" IS NOT NULL AND "startsAt" < "endsAt")
);
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_usage_limits_check" CHECK (
  ("maxTotalUses" IS NULL OR "maxTotalUses" > 0)
  AND ("maxUsesPerCustomer" IS NULL OR "maxUsesPerCustomer" > 0)
  AND "reservedCount" >= 0
  AND "redeemedCount" >= 0
  AND ("maxTotalUses" IS NULL OR ("reservedCount" + "redeemedCount") <= "maxTotalUses")
);
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_version_positive_check" CHECK ("version" >= 1);
ALTER TABLE "Coupon" ADD CONSTRAINT "Coupon_timestamps_check" CHECK ("createdAt" <= "updatedAt");

ALTER TABLE "CouponUsage" ADD CONSTRAINT "CouponUsage_bounds_check" CHECK (
  "reservedAt" < "expiresAt"
  AND ("discountAmountInToman" IS NULL OR "discountAmountInToman" >= 0)
  AND "createdAt" <= "updatedAt"
);
