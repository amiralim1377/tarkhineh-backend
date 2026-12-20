-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderFulfillmentType" AS ENUM ('DELIVERY', 'PICKUP', 'DINE_IN');

-- CreateEnum
CREATE TYPE "OrderLifecycleActorType" AS ENUM ('CUSTOMER', 'STAFF', 'SYSTEM');

-- CreateEnum
CREATE TYPE "OrderPromotionReservationStatus" AS ENUM ('NONE', 'RESERVED', 'REDEEMED', 'RELEASED');

-- CreateEnum
CREATE TYPE "OrderCurrency" AS ENUM ('TOMAN');

-- CreateEnum
CREATE TYPE "OrderPriceSource" AS ENUM ('BASE_PRICE', 'BRANCH_OVERRIDE');

-- CreateEnum
CREATE TYPE "OrderChargeType" AS ENUM ('SERVICE_FEE', 'PACKAGING_FEE', 'DELIVERY_FEE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "OrderTaxCalculationBasis" AS ENUM ('ITEMS_SUBTOTAL', 'ITEMS_SUBTOTAL_PLUS_TAXABLE_CHARGES');

-- CreateEnum
CREATE TYPE "OrderRoundingMode" AS ENUM ('HALF_UP', 'HALF_EVEN', 'FLOOR', 'CEILING');

-- CreateEnum
CREATE TYPE "OrderPromotionActivationSource" AS ENUM ('AUTOMATIC', 'COUPON');

-- CreateEnum
CREATE TYPE "OrderDiscountTargetType" AS ENUM ('PRODUCT', 'CATEGORY', 'ORDER');

-- CreateEnum
CREATE TYPE "OrderDiscountEffectType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- CreateEnum
CREATE TYPE "OrderDiscountApplicationBasis" AS ENUM ('PER_ELIGIBLE_UNIT', 'ONCE_PER_ELIGIBLE_LINE', 'ONCE_PER_ORDER');

-- CreateEnum
CREATE TYPE "OrderPromotionStackingMode" AS ENUM ('EXCLUSIVE', 'EXCLUSIVE_IN_GROUP', 'COMBINABLE');

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "branchNameFa" TEXT NOT NULL,
    "branchNameEn" TEXT,
    "customerId" TEXT NOT NULL,
    "placedByUserId" TEXT NOT NULL,
    "sourceCartId" TEXT,
    "pricingQuoteId" TEXT NOT NULL,
    "isPolicyConfigured" BOOLEAN NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "fulfillmentType" "OrderFulfillmentType" NOT NULL,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "deliveryAddressLine" TEXT,
    "deliveryCity" TEXT,
    "deliveryPostalCode" TEXT,
    "deliveryUnit" TEXT,
    "deliveryNotes" TEXT,
    "tableNumber" TEXT,
    "customerNote" TEXT,
    "currency" "OrderCurrency" NOT NULL DEFAULT 'TOMAN',
    "itemsSubtotalInToman" BIGINT NOT NULL,
    "lineDiscountsTotalInToman" BIGINT NOT NULL,
    "orderDiscountsTotalInToman" BIGINT NOT NULL,
    "discountsTotalInToman" BIGINT NOT NULL,
    "discountedItemsSubtotalInToman" BIGINT NOT NULL,
    "chargesTotalInToman" BIGINT NOT NULL,
    "taxRateBps" INTEGER NOT NULL,
    "taxCalculationBasis" "OrderTaxCalculationBasis" NOT NULL,
    "roundingMode" "OrderRoundingMode" NOT NULL,
    "taxableAmountInToman" BIGINT NOT NULL,
    "taxAmountInToman" BIGINT NOT NULL,
    "finalTotalInToman" BIGINT NOT NULL,
    "itemsCount" INTEGER NOT NULL,
    "totalQuantity" INTEGER NOT NULL,
    "promotionReservationKey" TEXT,
    "promotionReservationStatus" "OrderPromotionReservationStatus" NOT NULL DEFAULT 'NONE',
    "idempotencyKey" TEXT,
    "requestFingerprint" TEXT,
    "cancelledByActorType" "OrderLifecycleActorType",
    "cancelledByUserId" TEXT,
    "cancellationReason" TEXT,
    "placedAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "preparingStartedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "lineOrder" INTEGER NOT NULL,
    "branchMenuItemId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "nameEn" TEXT,
    "imageId" TEXT,
    "quantity" INTEGER NOT NULL,
    "basePriceInToman" BIGINT NOT NULL,
    "branchOverridePriceInToman" BIGINT,
    "effectiveUnitPriceInToman" BIGINT NOT NULL,
    "priceSource" "OrderPriceSource" NOT NULL,
    "lineTotalInToman" BIGINT NOT NULL,
    "lineDiscountTotalInToman" BIGINT NOT NULL,
    "orderDiscountAllocatedInToman" BIGINT NOT NULL,
    "totalDiscountInToman" BIGINT NOT NULL,
    "discountedLineTotalInToman" BIGINT NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_applied_charges" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "type" "OrderChargeType" NOT NULL,
    "label" TEXT NOT NULL,
    "amountInToman" BIGINT NOT NULL,
    "taxable" BOOLEAN NOT NULL,

    CONSTRAINT "order_applied_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_applied_promotions" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "promotionId" TEXT NOT NULL,
    "promotionName" TEXT NOT NULL,
    "promotionVersion" INTEGER NOT NULL,
    "campaignId" TEXT,
    "campaignName" TEXT,
    "activationSource" "OrderPromotionActivationSource" NOT NULL,
    "couponId" TEXT,
    "couponCode" TEXT,
    "targetType" "OrderDiscountTargetType" NOT NULL,
    "effectType" "OrderDiscountEffectType" NOT NULL,
    "percentageBps" INTEGER,
    "fixedAmountInToman" BIGINT,
    "applicationBasis" "OrderDiscountApplicationBasis",
    "maxDiscountAmountInToman" BIGINT,
    "priority" INTEGER NOT NULL,
    "stackingMode" "OrderPromotionStackingMode" NOT NULL,
    "exclusivityGroup" TEXT,
    "discountAmountInToman" BIGINT NOT NULL,

    CONSTRAINT "order_applied_promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_promotion_line_allocations" (
    "id" TEXT NOT NULL,
    "appliedPromotionId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "branchMenuItemId" TEXT NOT NULL,
    "allocatedDiscountInToman" BIGINT NOT NULL,

    CONSTRAINT "order_promotion_line_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus" NOT NULL,
    "changedByActorType" "OrderLifecycleActorType" NOT NULL,
    "changedByUserId" TEXT,
    "reason" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_orderNumber_key" ON "orders"("orderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "orders_pricingQuoteId_key" ON "orders"("pricingQuoteId");

-- CreateIndex
CREATE INDEX "orders_customerId_placedAt_idx" ON "orders"("customerId", "placedAt" DESC);

-- CreateIndex
CREATE INDEX "orders_customerId_status_placedAt_idx" ON "orders"("customerId", "status", "placedAt" DESC);

-- CreateIndex
CREATE INDEX "orders_organizationId_placedAt_idx" ON "orders"("organizationId", "placedAt" DESC);

-- CreateIndex
CREATE INDEX "orders_organizationId_branchId_status_placedAt_idx" ON "orders"("organizationId", "branchId", "status", "placedAt" DESC);

-- CreateIndex
CREATE INDEX "orders_branchId_status_placedAt_idx" ON "orders"("branchId", "status", "placedAt" DESC);

-- CreateIndex
CREATE INDEX "orders_promotionReservationKey_idx" ON "orders"("promotionReservationKey");

-- CreateIndex
CREATE INDEX "order_items_orderId_lineOrder_idx" ON "order_items"("orderId", "lineOrder");

-- CreateIndex
CREATE INDEX "order_items_menuItemId_idx" ON "order_items"("menuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_orderId_branchMenuItemId_key" ON "order_items"("orderId", "branchMenuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_orderId_lineOrder_key" ON "order_items"("orderId", "lineOrder");

-- CreateIndex
CREATE INDEX "order_applied_charges_orderId_sortOrder_idx" ON "order_applied_charges"("orderId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "order_applied_charges_orderId_code_key" ON "order_applied_charges"("orderId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "order_applied_charges_orderId_sortOrder_key" ON "order_applied_charges"("orderId", "sortOrder");

-- CreateIndex
CREATE INDEX "order_applied_promotions_orderId_sortOrder_idx" ON "order_applied_promotions"("orderId", "sortOrder");

-- CreateIndex
CREATE INDEX "order_applied_promotions_promotionId_idx" ON "order_applied_promotions"("promotionId");

-- CreateIndex
CREATE INDEX "order_applied_promotions_couponId_idx" ON "order_applied_promotions"("couponId");

-- CreateIndex
CREATE UNIQUE INDEX "order_applied_promotions_orderId_promotionId_key" ON "order_applied_promotions"("orderId", "promotionId");

-- CreateIndex
CREATE UNIQUE INDEX "order_applied_promotions_orderId_sortOrder_key" ON "order_applied_promotions"("orderId", "sortOrder");

-- CreateIndex
CREATE INDEX "order_promotion_line_allocations_orderItemId_idx" ON "order_promotion_line_allocations"("orderItemId");

-- CreateIndex
CREATE UNIQUE INDEX "order_promotion_line_allocations_appliedPromotionId_orderIt_key" ON "order_promotion_line_allocations"("appliedPromotionId", "orderItemId");

-- CreateIndex
CREATE INDEX "order_status_history_orderId_occurredAt_idx" ON "order_status_history"("orderId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "order_status_history_orderId_sequence_key" ON "order_status_history"("orderId", "sequence");

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_applied_charges" ADD CONSTRAINT "order_applied_charges_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_applied_promotions" ADD CONSTRAINT "order_applied_promotions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_promotion_line_allocations" ADD CONSTRAINT "order_promotion_line_allocations_appliedPromotionId_fkey" FOREIGN KEY ("appliedPromotionId") REFERENCES "order_applied_promotions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_promotion_line_allocations" ADD CONSTRAINT "order_promotion_line_allocations_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Partial Unique Indexes
CREATE UNIQUE INDEX "orders_sourceCartId_key"
  ON "orders" ("sourceCartId")
  WHERE "sourceCartId" IS NOT NULL;

CREATE UNIQUE INDEX "orders_customer_idempotency_key"
  ON "orders" ("customerId", "idempotencyKey")
  WHERE "idempotencyKey" IS NOT NULL;

-- Check Constraints
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_non_empty_ids_check" CHECK (
    btrim("orderNumber") <> '' AND
    btrim("organizationId") <> '' AND
    btrim("branchId") <> '' AND
    btrim("branchNameFa") <> '' AND
    btrim("customerId") <> '' AND
    btrim("placedByUserId") <> '' AND
    btrim("pricingQuoteId") <> '' AND
    ("sourceCartId" IS NULL OR btrim("sourceCartId") <> '') AND
    ("promotionReservationKey" IS NULL OR btrim("promotionReservationKey") <> '')
  ),
  ADD CONSTRAINT "orders_monetary_non_negative_check" CHECK (
    "itemsSubtotalInToman" >= 0 AND
    "lineDiscountsTotalInToman" >= 0 AND
    "orderDiscountsTotalInToman" >= 0 AND
    "discountsTotalInToman" >= 0 AND
    "discountedItemsSubtotalInToman" >= 0 AND
    "chargesTotalInToman" >= 0 AND
    "taxableAmountInToman" >= 0 AND
    "taxAmountInToman" >= 0 AND
    "finalTotalInToman" >= 0 AND
    "taxRateBps" >= 0 AND
    "taxRateBps" <= 10000
  ),
  ADD CONSTRAINT "orders_counts_and_version_check" CHECK (
    "itemsCount" >= 1 AND
    "totalQuantity" >= 1 AND
    "version" >= 1
  ),
  ADD CONSTRAINT "orders_idempotency_pair_check" CHECK (
    ("idempotencyKey" IS NULL) = ("requestFingerprint" IS NULL)
  ),
  ADD CONSTRAINT "orders_fulfillment_consistency_check" CHECK (
    (
      "fulfillmentType" = 'DELIVERY' AND
      "deliveryAddressLine" IS NOT NULL AND btrim("deliveryAddressLine") <> '' AND
      "contactName" IS NOT NULL AND btrim("contactName") <> '' AND
      "contactPhone" IS NOT NULL AND btrim("contactPhone") <> '' AND
      "tableNumber" IS NULL
    ) OR (
      "fulfillmentType" = 'PICKUP' AND
      "deliveryAddressLine" IS NULL AND
      "tableNumber" IS NULL
    ) OR (
      "fulfillmentType" = 'DINE_IN' AND
      "deliveryAddressLine" IS NULL
    )
  ),
  ADD CONSTRAINT "orders_cancellation_consistency_check" CHECK (
    (
      "status" = 'CANCELLED' AND
      "cancelledByActorType" IS NOT NULL AND
      "cancellationReason" IS NOT NULL AND btrim("cancellationReason") <> '' AND
      "cancelledAt" IS NOT NULL
    ) OR (
      "status" <> 'CANCELLED' AND
      "cancelledByActorType" IS NULL AND
      "cancelledByUserId" IS NULL AND
      "cancellationReason" IS NULL AND
      "cancelledAt" IS NULL
    )
  );

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_values_check" CHECK (
    "lineOrder" >= 0 AND
    "quantity" >= 1 AND
    btrim("branchMenuItemId") <> '' AND
    btrim("menuItemId") <> '' AND
    btrim("nameFa") <> '' AND
    "basePriceInToman" > 0 AND
    ("branchOverridePriceInToman" IS NULL OR "branchOverridePriceInToman" > 0) AND
    "effectiveUnitPriceInToman" > 0 AND
    "lineTotalInToman" >= 0 AND
    "lineDiscountTotalInToman" >= 0 AND
    "orderDiscountAllocatedInToman" >= 0 AND
    "totalDiscountInToman" >= 0 AND
    "discountedLineTotalInToman" >= 0
  );

ALTER TABLE "order_applied_charges"
  ADD CONSTRAINT "order_applied_charges_values_check" CHECK (
    "sortOrder" >= 0 AND
    btrim("code") <> '' AND
    btrim("label") <> '' AND
    "amountInToman" >= 0
  );

ALTER TABLE "order_applied_promotions"
  ADD CONSTRAINT "order_applied_promotions_values_check" CHECK (
    "sortOrder" >= 0 AND
    btrim("promotionId") <> '' AND
    btrim("promotionName") <> '' AND
    "promotionVersion" >= 1 AND
    "discountAmountInToman" >= 0
  );

ALTER TABLE "order_promotion_line_allocations"
  ADD CONSTRAINT "order_promotion_line_allocations_values_check" CHECK (
    btrim("branchMenuItemId") <> '' AND
    "allocatedDiscountInToman" >= 0
  );

ALTER TABLE "order_status_history"
  ADD CONSTRAINT "order_status_history_sequence_check" CHECK (
    "sequence" >= 0
  );
