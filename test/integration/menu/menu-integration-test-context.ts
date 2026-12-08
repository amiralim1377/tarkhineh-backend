import type { IntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';
import { registerIdentityAccessIntegrationTestContext } from '../identity-access/identity-access-integration-test-context.js';
import { registerOrganizationIntegrationTestContext } from '../organization/organization-integration-test-context.js';
import {
  BranchMenuCategoryFactory,
  BranchMenuItemCategoryFactory,
  BranchMenuItemFactory,
  MenuCategoryFactory,
  MenuItemFactory,
  MenuTestFixtureFactory,
} from './factories/index.js';

export function registerMenuIntegrationTestContext(
  infrastructure: IntegrationTestInfrastructure,
) {
  const identityAccess =
    registerIdentityAccessIntegrationTestContext(infrastructure);
  const organization =
    registerOrganizationIntegrationTestContext(infrastructure);

  let factories: {
    fixture: MenuTestFixtureFactory;
    category: MenuCategoryFactory;
    item: MenuItemFactory;
    branchMenuCategory: BranchMenuCategoryFactory;
    branchMenuItem: BranchMenuItemFactory;
    branchMenuItemCategory: BranchMenuItemCategoryFactory;
  } | null = null;

  return {
    get factories() {
      if (!factories) {
        const prisma = infrastructure.database.client;
        const cleanup = infrastructure.cleanup;

        factories = {
          fixture: new MenuTestFixtureFactory(
            identityAccess.factories.user,
            organization.factories.organization,
            organization.factories.branch,
          ),
          category: new MenuCategoryFactory(prisma, cleanup),
          item: new MenuItemFactory(prisma, cleanup),
          branchMenuCategory: new BranchMenuCategoryFactory(prisma, cleanup),
          branchMenuItem: new BranchMenuItemFactory(prisma, cleanup),
          branchMenuItemCategory: new BranchMenuItemCategoryFactory(
            prisma,
            cleanup,
          ),
        };
      }

      return factories;
    },
  };
}
