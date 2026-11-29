/*
  Warnings:

  - You are about to drop the column `displayOrder` on the `BranchMenuItem` table. All the data in the column will be lost.
  - You are about to drop the column `displayOrder` on the `MenuCategory` table. All the data in the column will be lost.
  - You are about to drop the `MenuItemCategory` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[id,branchId,organizationId]` on the table `BranchMenuItem` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "MenuItemCategory" DROP CONSTRAINT "MenuItemCategory_categoryId_organizationId_fkey";

-- DropForeignKey
ALTER TABLE "MenuItemCategory" DROP CONSTRAINT "MenuItemCategory_menuItemId_organizationId_fkey";

-- DropIndex
DROP INDEX "BranchMenuItem_branchId_organizationId_status_availability__idx";

-- DropIndex
DROP INDEX "MenuCategory_organizationId_status_displayOrder_idx";

-- AlterTable
ALTER TABLE "BranchMenuItem" DROP COLUMN "displayOrder";

-- AlterTable
ALTER TABLE "MenuCategory" DROP COLUMN "displayOrder",
ADD COLUMN     "ownerBranchId" TEXT;

-- AlterTable
ALTER TABLE "MenuItem" ADD COLUMN     "ownerBranchId" TEXT;

-- DropTable
DROP TABLE "MenuItemCategory";

-- CreateTable
CREATE TABLE "BranchMenuCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "menuCategoryId" TEXT NOT NULL,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchMenuCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchMenuItemCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "branchMenuItemId" TEXT NOT NULL,
    "branchMenuCategoryId" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchMenuItemCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BranchMenuCategory_branchId_organizationId_isVisible_displa_idx" ON "BranchMenuCategory"("branchId", "organizationId", "isVisible", "displayOrder");

-- CreateIndex
CREATE INDEX "BranchMenuCategory_menuCategoryId_organizationId_idx" ON "BranchMenuCategory"("menuCategoryId", "organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchMenuCategory_branchId_menuCategoryId_key" ON "BranchMenuCategory"("branchId", "menuCategoryId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchMenuCategory_id_branchId_organizationId_key" ON "BranchMenuCategory"("id", "branchId", "organizationId");

-- CreateIndex
CREATE INDEX "BranchMenuItemCategory_branchMenuCategoryId_displayOrder_idx" ON "BranchMenuItemCategory"("branchMenuCategoryId", "displayOrder");

-- CreateIndex
CREATE INDEX "BranchMenuItemCategory_branchMenuItemId_idx" ON "BranchMenuItemCategory"("branchMenuItemId");

-- CreateIndex
CREATE UNIQUE INDEX "BranchMenuItemCategory_branchMenuItemId_branchMenuCategoryI_key" ON "BranchMenuItemCategory"("branchMenuItemId", "branchMenuCategoryId");

-- CreateIndex
CREATE INDEX "BranchMenuItem_branchId_organizationId_status_availability_idx" ON "BranchMenuItem"("branchId", "organizationId", "status", "availability");

-- CreateIndex
CREATE UNIQUE INDEX "BranchMenuItem_id_branchId_organizationId_key" ON "BranchMenuItem"("id", "branchId", "organizationId");

-- CreateIndex
CREATE INDEX "MenuCategory_organizationId_status_idx" ON "MenuCategory"("organizationId", "status");

-- CreateIndex
CREATE INDEX "MenuCategory_ownerBranchId_organizationId_idx" ON "MenuCategory"("ownerBranchId", "organizationId");

-- CreateIndex
CREATE INDEX "MenuItem_ownerBranchId_organizationId_idx" ON "MenuItem"("ownerBranchId", "organizationId");

-- AddForeignKey
ALTER TABLE "MenuCategory" ADD CONSTRAINT "MenuCategory_ownerBranchId_organizationId_fkey" FOREIGN KEY ("ownerBranchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_ownerBranchId_organizationId_fkey" FOREIGN KEY ("ownerBranchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchMenuCategory" ADD CONSTRAINT "BranchMenuCategory_branchId_organizationId_fkey" FOREIGN KEY ("branchId", "organizationId") REFERENCES "Branch"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchMenuCategory" ADD CONSTRAINT "BranchMenuCategory_menuCategoryId_organizationId_fkey" FOREIGN KEY ("menuCategoryId", "organizationId") REFERENCES "MenuCategory"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchMenuItemCategory" ADD CONSTRAINT "BranchMenuItemCategory_branchMenuItemId_branchId_organizat_fkey" FOREIGN KEY ("branchMenuItemId", "branchId", "organizationId") REFERENCES "BranchMenuItem"("id", "branchId", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchMenuItemCategory" ADD CONSTRAINT "BranchMenuItemCategory_branchMenuCategoryId_branchId_organ_fkey" FOREIGN KEY ("branchMenuCategoryId", "branchId", "organizationId") REFERENCES "BranchMenuCategory"("id", "branchId", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;
