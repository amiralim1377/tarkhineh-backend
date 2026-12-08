import { describe, expect, it } from 'vitest';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';
import { registerMenuIntegrationTestContext } from './menu-integration-test-context.js';

const infrastructure = registerIntegrationTestInfrastructure();
const menuContext = registerMenuIntegrationTestContext(infrastructure);

let automaticallyCleanedRecordIds:
  | {
      userId: string;
      organizationId: string;
      branchId: string;
      categoryId: string;
      itemId: string;
      branchMenuCategoryId: string;
      branchMenuItemId: string;
      branchMenuItemCategoryId: string;
    }
  | undefined;

describe('MenuIntegrationTestContext', () => {
  it('should connect to the test database before accessing menu factories', () => {
    expect(infrastructure.database.isConnected).toBe(true);
  });

  it('should expose all menu-owned factories through its context', () => {
    const factories = menuContext.factories;

    expect(factories.fixture).toBeDefined();
    expect(factories.category).toBeDefined();
    expect(factories.item).toBeDefined();
    expect(factories.branchMenuCategory).toBeDefined();
    expect(factories.branchMenuItem).toBeDefined();
    expect(factories.branchMenuItemCategory).toBeDefined();
  });

  it('should reuse the same menu factory instances', () => {
    const first = menuContext.factories;
    const second = menuContext.factories;

    expect(first).toBe(second);
    expect(first.fixture).toBe(second.fixture);
    expect(first.category).toBe(second.category);
    expect(first.item).toBe(second.item);
    expect(first.branchMenuCategory).toBe(second.branchMenuCategory);
    expect(first.branchMenuItem).toBe(second.branchMenuItem);
    expect(first.branchMenuItemCategory).toBe(second.branchMenuItemCategory);
  });

  it('should compose a menu fixture from identity and organization factories', async () => {
    const factories = menuContext.factories;

    const context = await factories.fixture.create();

    const category = await factories.category.create({
      organizationId: context.organization.id,
      nameFa: 'نوشیدنی‌ها',
    });

    const item = await factories.item.create({
      organizationId: context.organization.id,
      nameFa: 'قهوه اسپرسو',
      basePrice: 120_000n,
      status: 'ACTIVE',
    });

    const branchMenuCategory = await factories.branchMenuCategory.create({
      organizationId: context.organization.id,
      branchId: context.branch.id,
      menuCategoryId: category.id,
      displayOrder: 1,
    });

    const branchMenuItem = await factories.branchMenuItem.create({
      organizationId: context.organization.id,
      branchId: context.branch.id,
      menuItemId: item.id,
      priceOverride: 130_000n,
    });

    const branchMenuItemCategory =
      await factories.branchMenuItemCategory.create({
        organizationId: context.organization.id,
        branchId: context.branch.id,
        branchMenuItemId: branchMenuItem.id,
        branchMenuCategoryId: branchMenuCategory.id,
        displayOrder: 2,
      });

    expect(context.organization.ownerUserId).toBe(context.user.id);

    expect(category.organizationId).toBe(context.organization.id);
    expect(item.organizationId).toBe(context.organization.id);

    expect(branchMenuCategory.branchId).toBe(context.branch.id);
    expect(branchMenuCategory.menuCategoryId).toBe(category.id);

    expect(branchMenuItem.branchId).toBe(context.branch.id);
    expect(branchMenuItem.menuItemId).toBe(item.id);
    expect(branchMenuItem.priceOverride).toBe(130_000n);

    expect(branchMenuItemCategory.branchId).toBe(context.branch.id);
    expect(branchMenuItemCategory.branchMenuItemId).toBe(branchMenuItem.id);
    expect(branchMenuItemCategory.branchMenuCategoryId).toBe(
      branchMenuCategory.id,
    );
    expect(branchMenuItemCategory.displayOrder).toBe(2);
  });

  it('should remove all created records during cleanup', async () => {
    const factories = menuContext.factories;
    const context = await factories.fixture.create();

    const category = await factories.category.create({
      organizationId: context.organization.id,
    });

    const item = await factories.item.create({
      organizationId: context.organization.id,
    });

    const branchMenuCategory = await factories.branchMenuCategory.create({
      organizationId: context.organization.id,
      branchId: context.branch.id,
      menuCategoryId: category.id,
    });

    const branchMenuItem = await factories.branchMenuItem.create({
      organizationId: context.organization.id,
      branchId: context.branch.id,
      menuItemId: item.id,
    });

    const branchMenuItemCategory =
      await factories.branchMenuItemCategory.create({
        organizationId: context.organization.id,
        branchId: context.branch.id,
        branchMenuItemId: branchMenuItem.id,
        branchMenuCategoryId: branchMenuCategory.id,
      });

    await infrastructure.cleanup.clean();

    const prisma = infrastructure.database.client;

    const [
      branchMenuItemCategoryCount,
      branchMenuItemCount,
      branchMenuCategoryCount,
      itemCount,
      categoryCount,
      branchCount,
      organizationCount,
      userCount,
    ] = await Promise.all([
      prisma.branchMenuItemCategory.count({
        where: { id: branchMenuItemCategory.id },
      }),
      prisma.branchMenuItem.count({
        where: { id: branchMenuItem.id },
      }),
      prisma.branchMenuCategory.count({
        where: { id: branchMenuCategory.id },
      }),
      prisma.menuItem.count({ where: { id: item.id } }),
      prisma.menuCategory.count({ where: { id: category.id } }),
      prisma.branch.count({
        where: {
          id: context.branch.id,
          organizationId: context.organization.id,
        },
      }),
      prisma.organization.count({
        where: { id: context.organization.id },
      }),
      prisma.user.count({ where: { id: context.user.id } }),
    ]);

    expect([
      branchMenuItemCategoryCount,
      branchMenuItemCount,
      branchMenuCategoryCount,
      itemCount,
      categoryCount,
      branchCount,
      organizationCount,
      userCount,
    ]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('should automatically clean up records after each test', async () => {
    const factories = menuContext.factories;
    const context = await factories.fixture.create();

    const category = await factories.category.create({
      organizationId: context.organization.id,
    });

    const item = await factories.item.create({
      organizationId: context.organization.id,
    });

    const branchMenuCategory = await factories.branchMenuCategory.create({
      organizationId: context.organization.id,
      branchId: context.branch.id,
      menuCategoryId: category.id,
    });

    const branchMenuItem = await factories.branchMenuItem.create({
      organizationId: context.organization.id,
      branchId: context.branch.id,
      menuItemId: item.id,
    });

    const branchMenuItemCategory =
      await factories.branchMenuItemCategory.create({
        organizationId: context.organization.id,
        branchId: context.branch.id,
        branchMenuItemId: branchMenuItem.id,
        branchMenuCategoryId: branchMenuCategory.id,
      });

    automaticallyCleanedRecordIds = {
      userId: context.user.id,
      organizationId: context.organization.id,
      branchId: context.branch.id,
      categoryId: category.id,
      itemId: item.id,
      branchMenuCategoryId: branchMenuCategory.id,
      branchMenuItemId: branchMenuItem.id,
      branchMenuItemCategoryId: branchMenuItemCategory.id,
    };
  });

  it('should have automatically removed records created by the previous test', async () => {
    expect(automaticallyCleanedRecordIds).toBeDefined();

    const ids = automaticallyCleanedRecordIds!;
    const prisma = infrastructure.database.client;

    const [
      branchMenuItemCategoryCount,
      branchMenuItemCount,
      branchMenuCategoryCount,
      itemCount,
      categoryCount,
      branchCount,
      organizationCount,
      userCount,
    ] = await Promise.all([
      prisma.branchMenuItemCategory.count({
        where: { id: ids.branchMenuItemCategoryId },
      }),
      prisma.branchMenuItem.count({
        where: { id: ids.branchMenuItemId },
      }),
      prisma.branchMenuCategory.count({
        where: { id: ids.branchMenuCategoryId },
      }),
      prisma.menuItem.count({ where: { id: ids.itemId } }),
      prisma.menuCategory.count({ where: { id: ids.categoryId } }),
      prisma.branch.count({
        where: {
          id: ids.branchId,
          organizationId: ids.organizationId,
        },
      }),
      prisma.organization.count({
        where: { id: ids.organizationId },
      }),
      prisma.user.count({ where: { id: ids.userId } }),
    ]);

    expect([
      branchMenuItemCategoryCount,
      branchMenuItemCount,
      branchMenuCategoryCount,
      itemCount,
      categoryCount,
      branchCount,
      organizationCount,
      userCount,
    ]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
});
