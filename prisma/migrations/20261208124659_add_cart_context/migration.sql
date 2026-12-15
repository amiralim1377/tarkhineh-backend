-- CreateEnum
CREATE TYPE "CartOwnerType" AS ENUM ('CUSTOMER', 'GUEST');

-- CreateEnum
CREATE TYPE "CartStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'MERGED', 'REPLACED', 'EXPIRED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "GuestCartSessionRevocationReason" AS ENUM ('CLAIMED', 'MERGED', 'REPLACED', 'EXPIRED');

-- CreateTable
CREATE TABLE "GuestCartSession" (
    "id" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "csrfTokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revocationReason" "GuestCartSessionRevocationReason",
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuestCartSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cart" (
    "id" TEXT NOT NULL,
    "ownerType" "CartOwnerType" NOT NULL,
    "customerId" TEXT,
    "guestId" TEXT,
    "branchId" TEXT,
    "status" "CartStatus" NOT NULL DEFAULT 'ACTIVE',
    "convertedToOrderId" TEXT,
    "mergedIntoCartId" TEXT,
    "replacedByCartId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CartItem" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "branchMenuItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CartItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GuestCartSession_guestId_key" ON "GuestCartSession"("guestId");

-- CreateIndex
CREATE UNIQUE INDEX "GuestCartSession_tokenHash_key" ON "GuestCartSession"("tokenHash");

-- CreateIndex
CREATE INDEX "GuestCartSession_expiresAt_idx" ON "GuestCartSession"("expiresAt");

-- CreateIndex
CREATE INDEX "GuestCartSession_revokedAt_expiresAt_idx" ON "GuestCartSession"("revokedAt", "expiresAt");

-- CreateIndex
CREATE INDEX "Cart_customerId_status_idx" ON "Cart"("customerId", "status");

-- CreateIndex
CREATE INDEX "Cart_guestId_status_idx" ON "Cart"("guestId", "status");

-- CreateIndex
CREATE INDEX "Cart_branchId_status_idx" ON "Cart"("branchId", "status");

-- CreateIndex
CREATE INDEX "Cart_status_lastActivityAt_idx" ON "Cart"("status", "lastActivityAt");

-- CreateIndex
CREATE UNIQUE INDEX "Cart_customerId_key" ON "Cart"("customerId") WHERE ("ownerType" = 'CUSTOMER' AND "customerId" IS NOT NULL AND "status" = 'ACTIVE');

-- CreateIndex
CREATE UNIQUE INDEX "Cart_guestId_key" ON "Cart"("guestId") WHERE ("ownerType" = 'GUEST' AND "guestId" IS NOT NULL AND "status" = 'ACTIVE');

-- CreateIndex
CREATE INDEX "CartItem_cartId_createdAt_idx" ON "CartItem"("cartId", "createdAt");

-- CreateIndex
CREATE INDEX "CartItem_branchMenuItemId_idx" ON "CartItem"("branchMenuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "CartItem_cartId_branchMenuItemId_key" ON "CartItem"("cartId", "branchMenuItemId");

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "Cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddCheckConstraints
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_owner_consistency_check" CHECK (
  ("ownerType" = 'CUSTOMER' AND "customerId" IS NOT NULL AND "guestId" IS NULL)
  OR ("ownerType" = 'GUEST' AND "guestId" IS NOT NULL AND "customerId" IS NULL)
);

ALTER TABLE "Cart" ADD CONSTRAINT "Cart_version_positive_check" CHECK ("version" >= 1);

ALTER TABLE "Cart" ADD CONSTRAINT "Cart_no_self_reference_check" CHECK (
  ("mergedIntoCartId" IS NULL OR "mergedIntoCartId" <> "id")
  AND ("replacedByCartId" IS NULL OR "replacedByCartId" <> "id")
);

ALTER TABLE "Cart" ADD CONSTRAINT "Cart_lifecycle_references_check" CHECK (
  ("status" = 'CONVERTED' AND "convertedToOrderId" IS NOT NULL AND "mergedIntoCartId" IS NULL AND "replacedByCartId" IS NULL)
  OR ("status" = 'MERGED' AND "mergedIntoCartId" IS NOT NULL AND "convertedToOrderId" IS NULL AND "replacedByCartId" IS NULL)
  OR ("status" = 'REPLACED' AND "replacedByCartId" IS NOT NULL AND "convertedToOrderId" IS NULL AND "mergedIntoCartId" IS NULL)
  OR ("status" IN ('ACTIVE', 'EXPIRED', 'ABANDONED') AND "convertedToOrderId" IS NULL AND "mergedIntoCartId" IS NULL AND "replacedByCartId" IS NULL)
);

ALTER TABLE "Cart" ADD CONSTRAINT "Cart_timestamps_check" CHECK (
  "createdAt" <= "updatedAt"
  AND "createdAt" <= "lastActivityAt"
  AND "lastActivityAt" <= "updatedAt"
);

ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_quantity_positive_check" CHECK ("quantity" > 0);

ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_timestamps_check" CHECK ("createdAt" <= "updatedAt");

ALTER TABLE "GuestCartSession" ADD CONSTRAINT "GuestCartSession_revocation_consistency_check" CHECK (
  ("revokedAt" IS NULL AND "revocationReason" IS NULL)
  OR ("revokedAt" IS NOT NULL AND "revocationReason" IS NOT NULL)
);
