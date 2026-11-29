import { Module } from '@nestjs/common';
import { MENU_CATEGORY_PORT } from './application/ports/menu-category.port.js';
import { PrismaMenuCategoryRepository } from './infrastructure/persistence/prisma-menu-category.repository.js';
import { BRANCH_MENU_ITEM_PORT } from './application/ports/branch-menu-item.port.js';
import { MENU_ITEM_PORT } from './application/ports/menu-item.port.js';
import { PrismaMenuItemRepository } from './infrastructure/persistence/prisma-menu-item.repository.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaBranchMenuItemRepository } from './infrastructure/persistence/prisma-branch-menu-item.repository.js';
import { CreateMenuCategoryHandler } from './application/commands/create-menu-category/create-menu-category.handler.js';
import { UpdateMenuCategoryHandler } from './application/commands/update-menu-category/update-menu-category.handler.js';
import { DeactivateMenuCategoryHandler } from './application/commands/deactivate-menu-category/deactivate-menu-category.handler.js';
import { ActivateMenuCategoryHandler } from './application/commands/activate-menu-category/activate-menu-category.handler.js';
import { ArchiveMenuCategoryHandler } from './application/commands/archive-menu-category/archive-menu-category.handler.js';
import { BRANCH_MENU_CATEGORY_PORT } from './application/ports/branch-menu-category.port.js';
import { PrismaBranchMenuCategoryRepository } from './infrastructure/persistence/prisma-branch-menu-category.repository.js';
import { BRANCH_MENU_ITEM_CATEGORY_PORT } from './application/ports/branch-menu-item-category.port.js';
import { PrismaBranchMenuItemCategoryRepository } from './infrastructure/persistence/prisma-branch-menu-item-category.repository.js';

@Module({
  imports: [PrismaModule],
  controllers: [],
  providers: [
    CreateMenuCategoryHandler,
    UpdateMenuCategoryHandler,
    DeactivateMenuCategoryHandler,
    ActivateMenuCategoryHandler,
    ArchiveMenuCategoryHandler,
    {
      provide: MENU_CATEGORY_PORT,
      useClass: PrismaMenuCategoryRepository,
    },
    {
      provide: MENU_ITEM_PORT,
      useClass: PrismaMenuItemRepository,
    },
    {
      provide: BRANCH_MENU_ITEM_PORT,
      useClass: PrismaBranchMenuItemRepository,
    },
    {
      provide: BRANCH_MENU_CATEGORY_PORT,
      useClass: PrismaBranchMenuCategoryRepository,
    },
    {
      provide: BRANCH_MENU_ITEM_CATEGORY_PORT,
      useClass: PrismaBranchMenuItemCategoryRepository,
    },
  ],
  exports: [],
})
export class MenuModule {}
