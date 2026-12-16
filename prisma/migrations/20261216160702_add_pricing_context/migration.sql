-- CreateEnum
CREATE TYPE "PricingCurrency" AS ENUM ('TOMAN');

-- CreateEnum
CREATE TYPE "PricingRoundingMode" AS ENUM ('HALF_UP', 'HALF_EVEN', 'FLOOR', 'CEIL');

-- CreateEnum
CREATE TYPE "PricingTaxCalculationBasis" AS ENUM ('ITEMS_SUBTOTAL', 'SUBTOTAL_AND_TAXABLE_CHARGES');

-- CreateEnum
CREATE TYPE "PricingChargeType" AS ENUM ('PACKAGING', 'DELIVERY', 'SERVICE', 'OTHER');

-- CreateEnum
CREATE TYPE "PricingChargeApplicability" AS ENUM ('ALWAYS', 'DELIVERY_ONLY', 'PICKUP_ONLY', 'DINE_IN_ONLY', 'EXPLICIT_ONLY');

-- CreateEnum
CREATE TYPE "PricingFulfillmentType" AS ENUM ('UNSPECIFIED', 'DELIVERY', 'PICKUP', 'DINE_IN');

-- CreateEnum
CREATE TYPE "PricingQuotePurpose" AS ENUM ('CART_PREVIEW', 'ORDER_CHECKOUT', 'MANUAL_QUOTE');

-- CreateEnum
CREATE TYPE "PricingQuoteStatus" AS ENUM ('CALCULATED', 'ISSUED');

-- CreateEnum
CREATE TYPE "PricingPriceSource" AS ENUM ('BASE_PRICE', 'BRANCH_OVERRIDE');

-- CreateTable
CREATE TABLE "BranchPricingPolicy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "currency" "PricingCurrency" NOT NULL DEFAULT 'TOMAN',
    "taxRateBps" INTEGER NOT NULL DEFAULT 0,
    "taxCalculationBasis" "PricingTaxCalculationBasis" NOT NULL DEFAULT 'ITEMS_SUBTOTAL',
    "roundingMode" "PricingRoundingMode" NOT NULL DEFAULT 'HALF_UP',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchPricingPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchPricingChargeRule" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "PricingChargeType" NOT NULL,
    "label" TEXT NOT NULL,
    "amountInToman" BIGINT NOT NULL,
    "applicability" "PricingChargeApplicability" NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT false,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchPricingChargeRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceQuote" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "branchId" TEXT,
    "purpose" "PricingQuotePurpose" NOT NULL,
    "fulfillmentType" "PricingFulfillmentType" NOT NULL,
    "requestedByUserId" TEXT,
    "cartId" TEXT,
    "status" "PricingQuoteStatus" NOT NULL,
    "currency" "PricingCurrency" NOT NULL DEFAULT 'TOMAN',
    "itemsSubtotalInToman" BIGINT NOT NULL,
    "chargesTotalInToman" BIGINT NOT NULL,
    "taxRateBps" INTEGER NOT NULL,
    "taxCalculationBasis" "PricingTaxCalculationBasis" NOT NULL,
    "roundingMode" "PricingRoundingMode" NOT NULL,
    "taxableAmountInToman" BIGINT NOT NULL,
    "taxAmountInToman" BIGINT NOT NULL,
    "finalTotalInToman" BIGINT NOT NULL,
    "orderableItemsCount" INTEGER NOT NULL,
    "unavailableItemsCount" INTEGER NOT NULL,
    "totalQuantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceQuote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceQuoteLine" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "branchMenuItemId" TEXT NOT NULL,
    "menuItemId" TEXT,
    "quantity" INTEGER NOT NULL,
    "basePriceInToman" BIGINT,
    "branchOverridePriceInToman" BIGINT,
    "effectiveUnitPriceInToman" BIGINT,
    "priceSource" "PricingPriceSource",
    "lineTotalInToman" BIGINT,
    "isOrderable" BOOLEAN NOT NULL,
    "includedInSubtotal" BOOLEAN NOT NULL,
    "unavailableReason" TEXT,
    "lineOrder" INTEGER NOT NULL,

    CONSTRAINT "PriceQuoteLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceQuoteCharge" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "PricingChargeType" NOT NULL,
    "label" TEXT NOT NULL,
    "amountInToman" BIGINT NOT NULL,
    "taxable" BOOLEAN NOT NULL,
    "chargeOrder" INTEGER NOT NULL,

    CONSTRAINT "PriceQuoteCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BranchPricingPolicy_branchId_key" ON "BranchPricingPolicy"("branchId");

-- CreateIndex
CREATE INDEX "BranchPricingPolicy_organizationId_idx" ON "BranchPricingPolicy"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchPricingPolicy_organizationId_branchId_key" ON "BranchPricingPolicy"("organizationId", "branchId");

-- CreateIndex
CREATE INDEX "BranchPricingChargeRule_policyId_idx" ON "BranchPricingChargeRule"("policyId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchPricingChargeRule_policyId_code_key" ON "BranchPricingChargeRule"("policyId", "code");

-- CreateIndex
CREATE INDEX "PriceQuote_branchId_createdAt_idx" ON "PriceQuote"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceQuote_cartId_createdAt_idx" ON "PriceQuote"("cartId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceQuote_requestedByUserId_createdAt_idx" ON "PriceQuote"("requestedByUserId", "createdAt");

-- CreateIndex
CREATE INDEX "PriceQuoteLine_quoteId_lineOrder_idx" ON "PriceQuoteLine"("quoteId", "lineOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PriceQuoteLine_quoteId_branchMenuItemId_key" ON "PriceQuoteLine"("quoteId", "branchMenuItemId");

-- CreateIndex
CREATE INDEX "PriceQuoteCharge_quoteId_chargeOrder_idx" ON "PriceQuoteCharge"("quoteId", "chargeOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PriceQuoteCharge_quoteId_code_key" ON "PriceQuoteCharge"("quoteId", "code");

-- AddForeignKey
ALTER TABLE "BranchPricingChargeRule" ADD CONSTRAINT "BranchPricingChargeRule_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "BranchPricingPolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceQuoteLine" ADD CONSTRAINT "PriceQuoteLine_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "PriceQuote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceQuoteCharge" ADD CONSTRAINT "PriceQuoteCharge_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "PriceQuote"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- AddCheckConstraints
ALTER TABLE "BranchPricingPolicy" ADD CONSTRAINT "BranchPricingPolicy_tax_rate_range_check" CHECK ("taxRateBps" >= 0 AND "taxRateBps" <= 10000);
ALTER TABLE "BranchPricingPolicy" ADD CONSTRAINT "BranchPricingPolicy_version_positive_check" CHECK ("version" >= 1);
ALTER TABLE "BranchPricingPolicy" ADD CONSTRAINT "BranchPricingPolicy_timestamps_check" CHECK ("createdAt" <= "updatedAt");

ALTER TABLE "BranchPricingChargeRule" ADD CONSTRAINT "BranchPricingChargeRule_amount_non_negative_check" CHECK ("amountInToman" >= 0);
ALTER TABLE "BranchPricingChargeRule" ADD CONSTRAINT "BranchPricingChargeRule_timestamps_check" CHECK ("createdAt" <= "updatedAt");

ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_amounts_non_negative_check" CHECK (
  "itemsSubtotalInToman" >= 0
  AND "chargesTotalInToman" >= 0
  AND "taxableAmountInToman" >= 0
  AND "taxAmountInToman" >= 0
  AND "finalTotalInToman" >= 0
);
ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_tax_rate_range_check" CHECK ("taxRateBps" >= 0 AND "taxRateBps" <= 10000);
ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_final_total_equation_check" CHECK (
  "finalTotalInToman" = "itemsSubtotalInToman" + "chargesTotalInToman" + "taxAmountInToman"
);
ALTER TABLE "PriceQuote" ADD CONSTRAINT "PriceQuote_counts_non_negative_check" CHECK (
  "orderableItemsCount" >= 0
  AND "unavailableItemsCount" >= 0
  AND "totalQuantity" >= 0
);

ALTER TABLE "PriceQuoteLine" ADD CONSTRAINT "PriceQuoteLine_quantity_positive_check" CHECK ("quantity" > 0);
ALTER TABLE "PriceQuoteLine" ADD CONSTRAINT "PriceQuoteLine_prices_consistency_check" CHECK (
  (
    "basePriceInToman" IS NULL
    AND "branchOverridePriceInToman" IS NULL
    AND "effectiveUnitPriceInToman" IS NULL
    AND "priceSource" IS NULL
    AND "lineTotalInToman" IS NULL
    AND "isOrderable" = false
    AND "includedInSubtotal" = false
  )
  OR (
    "basePriceInToman" > 0
    AND ("branchOverridePriceInToman" IS NULL OR "branchOverridePriceInToman" > 0)
    AND "effectiveUnitPriceInToman" > 0
    AND "priceSource" IS NOT NULL
    AND "lineTotalInToman" >= 0
    AND ("includedInSubtotal" = false OR "isOrderable" = true)
  )
);

ALTER TABLE "PriceQuoteCharge" ADD CONSTRAINT "PriceQuoteCharge_amount_non_negative_check" CHECK ("amountInToman" >= 0);
