import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { MENU_CATEGORY_PORT } from './application/ports/menu-category.port.js';
import { PrismaMenuCategoryRepository } from './infrastructure/persistence/prisma-menu-category.repository.js';
import { BRANCH_MENU_ITEM_PORT } from './application/ports/branch-menu-item.port.js';
import { MENU_ITEM_PORT } from './application/ports/menu-item.port.js';
import { PrismaMenuItemRepository } from './infrastructure/persistence/prisma-menu-item.repository.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PROMOTION_MENU_TARGET_LOOKUP } from './contracts/promotion-menu-target-lookup.contract.js';
import { PrismaPromotionMenuTargetLookupRepository } from './infrastructure/persistence/prisma-promotion-menu-target-lookup.repository.js';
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
import { AccessControlModule } from '../access-control/access-control.module.js';
import { MENU_CATEGORY_CREATION_AUTHORIZATION_PORT } from './application/ports/menu-category-creation-authorization.port.js';
import { MenuCategoryCreationAuthorizationAdapter } from './infrastructure/authorization/menu-category-creation-authorization.adapter.js';
import { SharedModule } from '../../shared/shared.module.js';
import { MenuCategoriesController } from './presentation/http/controllers/menu-categories.controller.js';
import { MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT } from './application/ports/menu-category-update-authorization.port.js';
import { MenuCategoryUpdateAuthorizationAdapter } from './infrastructure/authorization/menu-category-update-authorization.adapter.js';
import { MENU_CATEGORY_STATUS_AUTHORIZATION_PORT } from './application/ports/menu-category-status-authorization.port.js';
import { MenuCategoryStatusAuthorizationAdapter } from './infrastructure/authorization/menu-category-status-authorization.adapter.js';
import { MENU_CATEGORY_ARCHIVE_AUTHORIZATION_PORT } from './application/ports/menu-category-archive-authorization.port.js';
import { MenuCategoryArchiveAuthorizationAdapter } from './infrastructure/authorization/menu-category-archive-authorization.adapter.js';
import { MENU_CATEGORY_RESTORE_AUTHORIZATION_PORT } from './application/ports/menu-category-restore-authorization.port.js';
import { MenuCategoryRestoreAuthorizationAdapter } from './infrastructure/authorization/menu-category-restore-authorization.adapter.js';
import { RestoreMenuCategoryHandler } from './application/commands/restore-menu-category/restore-menu-category.handler.js';
import { MENU_CATEGORY_READ_PORT } from './application/ports/menu-category-read.port.js';
import { PrismaMenuCategoryReadRepository } from './infrastructure/persistence/prisma-menu-category-read.repository.js';
import { MENU_CATEGORY_READ_AUTHORIZATION_PORT } from './application/ports/menu-category-read-authorization.port.js';
import { MenuCategoryReadAuthorizationAdapter } from './infrastructure/authorization/menu-category-read-authorization.adapter.js';
import { GetMenuCategoryByIdHandler } from './application/queries/get-menu-category-by-id/get-menu-category-by-id.handler.js';
import { GetMenuCategoriesHandler } from './application/queries/get-menu-categories/get-menu-categories.handler.js';
import { MenuItemsController } from './presentation/http/controllers/menu-items.controller.js';
import { CreateMenuItemHandler } from './application/commands/create-menu-item/create-menu-item.handler.js';
import { MenuItemCreationAuthorizationAdapter } from './infrastructure/authorization/menu-item-creation-authorization.adapter.js';
import { MENU_ITEM_CREATION_AUTHORIZATION_PORT } from './application/ports/menu-item-creation-authorization.port.js';
import { MENU_ITEM_UPDATE_AUTHORIZATION_PORT } from './application/ports/menu-item-update-authorization.port.js';
import { MenuItemUpdateAuthorizationAdapter } from './infrastructure/authorization/menu-item-update-authorization.adapter.js';
import { UpdateMenuItemHandler } from './application/commands/update-menu-item/update-menu-item.handler.js';
import { MENU_ITEM_BASE_PRICE_AUTHORIZATION_PORT } from './application/ports/menu-item-base-price-authorization.port.js';
import { ChangeMenuItemBasePriceHandler } from './application/commands/change-menu-item-base-price/change-menu-item-base-price.handler.js';
import { MenuItemBasePriceAuthorizationAdapter } from './infrastructure/authorization/menu-item-base-price-authorization.adapter.js';
import { MENU_ITEM_STATUS_AUTHORIZATION_PORT } from './application/ports/menu-item-status-authorization.port.js';
import { MenuItemStatusAuthorizationAdapter } from './infrastructure/authorization/menu-item-status-authorization.adapter.js';
import { ActivateMenuItemHandler } from './application/commands/activate-menu-item/activate-menu-item.handler.js';
import { MENU_ITEM_ARCHIVE_AUTHORIZATION_PORT } from './application/ports/menu-item-archive-authorization.port.js';
import { MenuItemArchiveAuthorizationAdapter } from './infrastructure/authorization/menu-item-archive-authorization.adapter.js';
import { ArchiveMenuItemHandler } from './application/commands/archive-menu-item/archive-menu-item.handler.js';
import { MENU_ITEM_RESTORE_AUTHORIZATION_PORT } from './application/ports/menu-item-restore-authorization.port.js';
import { RestoreMenuItemHandler } from './application/commands/restore-menu-item/restore-menu-item.handler.js';
import { MenuItemRestoreAuthorizationAdapter } from './infrastructure/authorization/menu-item-restore-authorization.adapter.js';
import { MENU_ITEM_READ_PORT } from './application/ports/menu-item-read.port.js';
import { PrismaMenuItemReadRepository } from './infrastructure/persistence/prisma-menu-item-read.repository.js';
import { MENU_ITEM_READ_AUTHORIZATION_PORT } from './application/ports/menu-item-read-authorization.port.js';
import { MenuItemReadAuthorizationAdapter } from './infrastructure/authorization/menu-item-read-authorization.adapter.js';
import { GetMenuItemByIdHandler } from './application/queries/get-menu-item-by-id/get-menu-item-by-id.handler.js';
import { GetMenuItemsHandler } from './application/queries/get-menu-items/get-menu-items.handler.js';
import { BRANCH_MENU_CATEGORY_CREATION_AUTHORIZATION_PORT } from './application/ports/branch-menu-category-creation-authorization.port.js';
import { CreateBranchMenuCategoryHandler } from './application/commands/create-branch-menu-category/create-branch-menu-category.handler.js';
import { BranchMenuCategoryCreationAuthorizationAdapter } from './infrastructure/authorization/branch-menu-category-creation-authorization.adapter.js';
import { BranchMenuCategoriesController } from './presentation/http/controllers/branch-menu-categories.controller.js';
import { BRANCH_MENU_CATEGORY_VISIBILITY_AUTHORIZATION_PORT } from './application/ports/branch-menu-category-visibility-authorization.port.js';
import { BranchMenuCategoryVisibilityAuthorizationAdapter } from './infrastructure/authorization/branch-menu-category-visibility-authorization.adapter.js';
import { HideBranchMenuCategoryHandler } from './application/commands/hide-branch-menu-category/hide-branch-menu-category.handler.js';
import { ShowBranchMenuCategoryHandler } from './application/commands/show-branch-menu-category/show-branch-menu-category.handler.js';
import { BRANCH_MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT } from './application/ports/branch-menu-category-update-authorization.port.js';
import { ChangeBranchMenuCategoryDisplayOrderHandler } from './application/commands/change-branch-menu-category-display-order/change-branch-menu-category-display-order.handler.js';
import { BranchMenuCategoryUpdateAuthorizationAdapter } from './infrastructure/authorization/branch-menu-category-update-authorization.adapter.js';
import { BRANCH_MENU_CATEGORY_READ_PORT } from './application/ports/branch-menu-category-read.port.js';
import { BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT } from './application/ports/branch-menu-category-read-authorization.port.js';
import { BranchMenuCategoryReadAuthorizationAdapter } from './infrastructure/authorization/branch-menu-category-read-authorization.adapter.js';
import { PrismaBranchMenuCategoryReadRepository } from './infrastructure/persistence/prisma-branch-menu-category-read.repository.js';
import { GetBranchMenuCategoriesHandler } from './application/queries/get-branch-menu-categories/get-branch-menu-categories.handler.js';
import { GetBranchMenuCategoryByIdHandler } from './application/queries/get-branch-menu-category-by-id/get-branch-menu-category-by-id.handler.js';
import { BRANCH_MENU_ITEM_ASSIGNMENT_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-assignment-authorization.port.js';
import { BranchMenuItemAssignmentAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-assignment-authorization.adapter.js';
import { CreateBranchMenuItemHandler } from './application/commands/create-branch-menu-item/create-branch-menu-item.handler.js';
import { BranchMenuItemsController } from './presentation/http/controllers/branch-menu-items.controller.js';
import { BRANCH_MENU_ITEM_PRICE_OVERRIDE_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-price-override-authorization.port.js';
import { BranchMenuItemPriceOverrideAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-price-override-authorization.adapter.js';
import { ChangeBranchMenuItemPriceOverrideHandler } from './application/commands/change-branch-menu-item-price-override/change-branch-menu-item-price-override.handler.js';
import { ClearBranchMenuItemPriceOverrideHandler } from './application/commands/clear-branch-menu-item-price-override/clear-branch-menu-item-price-override.handler.js';
import { BRANCH_MENU_ITEM_STATUS_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-status-authorization.port.js';
import { BranchMenuItemStatusAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-status-authorization.adapter.js';
import { DeactivateBranchMenuItemHandler } from './application/commands/deactivate-branch-menu-item/deactivate-branch-menu-item.handler.js';
import { ActivateBranchMenuItemHandler } from './application/commands/activate-branch-menu-item/activate-branch-menu-item.handler.js';
import { BRANCH_MENU_ITEM_AVAILABILITY_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-availability-authorization.port.js';
import { MarkBranchMenuItemAvailableHandler } from './application/commands/mark-branch-menu-item-available/mark-branch-menu-item-available.handler.js';
import { BranchMenuItemAvailabilityAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-availability-authorization.adapter.js';
import { MarkBranchMenuItemUnavailableHandler } from './application/commands/mark-branch-menu-item-unavailable/mark-branch-menu-item-unavailable.handler.js';
import { BRANCH_MENU_ITEM_READ_PORT } from './application/ports/branch-menu-item-read.port.js';
import { BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-read-authorization.port.js';
import { BranchMenuItemReadAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-read-authorization.adapter.js';
import { PrismaBranchMenuItemReadRepository } from './infrastructure/persistence/prisma-branch-menu-item-read.repository.js';
import { GetBranchMenuItemByIdHandler } from './application/queries/get-branch-menu-item-by-id/get-branch-menu-item-by-id.handler.js';
import { GetBranchMenuItemsHandler } from './application/queries/get-branch-menu-items/get-branch-menu-items.handler.js';
import { BRANCH_MENU_ITEM_CATEGORY_CREATION_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-category-creation-authorization.port.js';
import { BRANCH_MENU_ITEM_CATEGORY_DISPLAY_ORDER_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-category-display-order-authorization.port.js';
import { BRANCH_MENU_ITEM_CATEGORY_REMOVAL_AUTHORIZATION_PORT } from './application/ports/branch-menu-item-category-removal-authorization.port.js';
import { CreateBranchMenuItemCategoryHandler } from './application/commands/create-branch-menu-item-category/create-branch-menu-item-category.handler.js';
import { BranchMenuItemCategoryCreationAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-category-creation-authorization.adapter.js';
import { BranchMenuItemCategoryDisplayOrderAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-category-display-order-authorization.adapter.js';
import { BranchMenuItemCategoryRemovalAuthorizationAdapter } from './infrastructure/authorization/branch-menu-item-category-removal-authorization.adapter.js';
import { BranchMenuItemCategoriesController } from './presentation/http/controllers/branch-menu-item-categories.controller.js';
import { ChangeBranchMenuItemCategoryDisplayOrderHandler } from './application/commands/change-branch-menu-item-category-display-order/change-branch-menu-item-category-display-order.handler.js';
import { RemoveBranchMenuItemCategoryHandler } from './application/commands/remove-branch-menu-item-category/remove-branch-menu-item-category.handler.js';
import { BRANCH_MENU_ITEM_CATEGORY_READ_PORT } from './application/ports/branch-menu-item-category-read.port.js';
import { PrismaBranchMenuItemCategoryReadRepository } from './infrastructure/persistence/prisma-branch-menu-item-category-read.repository.js';
import { GetBranchMenuItemCategoriesHandler } from './application/queries/get-branch-menu-item-categories/get-branch-menu-item-categories.handler.js';
import { PublicMenuController } from './presentation/http/controllers/public-menu.controller.js';
import { GetPublicBranchMenuHandler } from './application/queries/get-public-branch-menu/get-public-branch-menu.handler.js';
import { GetPublicBranchMenuCategoryItemsHandler } from './application/queries/get-public-branch-menu-category-items/get-public-branch-menu-category-items.handler.js';
import { PUBLIC_MENU_READ_PORT } from './application/ports/public-menu-read.port.js';
import { PrismaPublicMenuReadRepository } from './infrastructure/persistence/prisma-public-menu-read.repository.js';
import { PUBLIC_BRANCH_MENU_ITEM_LOOKUP } from './contracts/public-branch-menu-item-lookup.contract.js';
import { PrismaPublicBranchMenuItemLookupRepository } from './infrastructure/persistence/prisma-public-branch-menu-item-lookup.repository.js';
@Module({
  imports: [CqrsModule, PrismaModule, AccessControlModule, SharedModule],
  controllers: [
    MenuCategoriesController,
    MenuItemsController,
    BranchMenuCategoriesController,
    BranchMenuItemsController,
    BranchMenuItemCategoriesController,
    PublicMenuController,
  ],
  providers: [
    CreateMenuCategoryHandler,
    UpdateMenuCategoryHandler,
    DeactivateMenuCategoryHandler,
    ActivateMenuCategoryHandler,
    ArchiveMenuCategoryHandler,
    RestoreMenuCategoryHandler,
    GetMenuCategoryByIdHandler,
    GetMenuCategoriesHandler,
    // menu-item
    CreateMenuItemHandler,
    UpdateMenuItemHandler,
    ChangeMenuItemBasePriceHandler,
    ActivateMenuItemHandler,
    ArchiveMenuItemHandler,
    RestoreMenuItemHandler,
    GetMenuItemByIdHandler,
    GetMenuItemsHandler,
    // menu-category-branch
    CreateBranchMenuCategoryHandler,
    HideBranchMenuCategoryHandler,
    ShowBranchMenuCategoryHandler,
    ChangeBranchMenuCategoryDisplayOrderHandler,
    GetBranchMenuCategoriesHandler,
    GetBranchMenuCategoryByIdHandler,
    // branch menu item assignment
    CreateBranchMenuItemHandler,
    ChangeBranchMenuItemPriceOverrideHandler,
    ClearBranchMenuItemPriceOverrideHandler,
    DeactivateBranchMenuItemHandler,
    ActivateBranchMenuItemHandler,
    MarkBranchMenuItemAvailableHandler,
    MarkBranchMenuItemUnavailableHandler,
    GetBranchMenuItemByIdHandler,
    GetBranchMenuItemsHandler,
    // branch menu item category
    CreateBranchMenuItemCategoryHandler,
    ChangeBranchMenuItemCategoryDisplayOrderHandler,
    RemoveBranchMenuItemCategoryHandler,
    GetBranchMenuItemCategoriesHandler,
    GetPublicBranchMenuHandler,
    GetPublicBranchMenuCategoryItemsHandler,

    // menu-category adapter
    MenuCategoryCreationAuthorizationAdapter,
    MenuCategoryUpdateAuthorizationAdapter,
    MenuCategoryStatusAuthorizationAdapter,
    MenuCategoryArchiveAuthorizationAdapter,
    MenuCategoryRestoreAuthorizationAdapter,
    MenuCategoryReadAuthorizationAdapter,
    // menu-item adapter
    MenuItemCreationAuthorizationAdapter,
    MenuItemUpdateAuthorizationAdapter,
    MenuItemBasePriceAuthorizationAdapter,
    MenuItemStatusAuthorizationAdapter,
    MenuItemArchiveAuthorizationAdapter,
    MenuItemRestoreAuthorizationAdapter,
    MenuItemReadAuthorizationAdapter,
    //branch menu category assignment
    BranchMenuCategoryCreationAuthorizationAdapter,
    BranchMenuCategoryVisibilityAuthorizationAdapter,
    BranchMenuCategoryUpdateAuthorizationAdapter,
    BranchMenuCategoryReadAuthorizationAdapter,
    // branch menu item assignment
    BranchMenuItemAssignmentAuthorizationAdapter,
    BranchMenuItemPriceOverrideAuthorizationAdapter,
    BranchMenuItemStatusAuthorizationAdapter,
    BranchMenuItemAvailabilityAuthorizationAdapter,
    BranchMenuItemReadAuthorizationAdapter,
    // branch menu item category assignment
    BranchMenuItemCategoryCreationAuthorizationAdapter,
    BranchMenuItemCategoryDisplayOrderAuthorizationAdapter,
    BranchMenuItemCategoryRemovalAuthorizationAdapter,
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
    {
      provide: MENU_CATEGORY_CREATION_AUTHORIZATION_PORT,
      useExisting: MenuCategoryCreationAuthorizationAdapter,
    },
    {
      provide: MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT,
      useExisting: MenuCategoryUpdateAuthorizationAdapter,
    },
    {
      provide: MENU_CATEGORY_STATUS_AUTHORIZATION_PORT,
      useExisting: MenuCategoryStatusAuthorizationAdapter,
    },
    {
      provide: MENU_CATEGORY_ARCHIVE_AUTHORIZATION_PORT,
      useExisting: MenuCategoryArchiveAuthorizationAdapter,
    },
    {
      provide: MENU_CATEGORY_RESTORE_AUTHORIZATION_PORT,
      useExisting: MenuCategoryRestoreAuthorizationAdapter,
    },
    {
      provide: MENU_CATEGORY_READ_PORT,
      useClass: PrismaMenuCategoryReadRepository,
    },
    {
      provide: MENU_CATEGORY_READ_AUTHORIZATION_PORT,
      useExisting: MenuCategoryReadAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_CREATION_AUTHORIZATION_PORT,
      useExisting: MenuItemCreationAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_UPDATE_AUTHORIZATION_PORT,
      useExisting: MenuItemUpdateAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_BASE_PRICE_AUTHORIZATION_PORT,
      useExisting: MenuItemBasePriceAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_STATUS_AUTHORIZATION_PORT,
      useExisting: MenuItemStatusAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_ARCHIVE_AUTHORIZATION_PORT,
      useExisting: MenuItemArchiveAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_RESTORE_AUTHORIZATION_PORT,
      useExisting: MenuItemRestoreAuthorizationAdapter,
    },
    {
      provide: MENU_ITEM_READ_PORT,
      useClass: PrismaMenuItemReadRepository,
    },
    {
      provide: MENU_ITEM_READ_AUTHORIZATION_PORT,
      useExisting: MenuItemReadAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_CATEGORY_CREATION_AUTHORIZATION_PORT,
      useExisting: BranchMenuCategoryCreationAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_CATEGORY_VISIBILITY_AUTHORIZATION_PORT,
      useExisting: BranchMenuCategoryVisibilityAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_CATEGORY_UPDATE_AUTHORIZATION_PORT,
      useExisting: BranchMenuCategoryUpdateAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_CATEGORY_READ_PORT,
      useClass: PrismaBranchMenuCategoryReadRepository,
    },
    {
      provide: BRANCH_MENU_CATEGORY_READ_AUTHORIZATION_PORT,
      useExisting: BranchMenuCategoryReadAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_ASSIGNMENT_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemAssignmentAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_PRICE_OVERRIDE_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemPriceOverrideAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_STATUS_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemStatusAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_AVAILABILITY_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemAvailabilityAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_READ_PORT,
      useClass: PrismaBranchMenuItemReadRepository,
    },
    {
      provide: BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemReadAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_CATEGORY_CREATION_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemCategoryCreationAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_CATEGORY_DISPLAY_ORDER_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemCategoryDisplayOrderAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_CATEGORY_REMOVAL_AUTHORIZATION_PORT,
      useExisting: BranchMenuItemCategoryRemovalAuthorizationAdapter,
    },
    {
      provide: BRANCH_MENU_ITEM_CATEGORY_READ_PORT,
      useClass: PrismaBranchMenuItemCategoryReadRepository,
    },
    {
      provide: PUBLIC_MENU_READ_PORT,
      useClass: PrismaPublicMenuReadRepository,
    },
    {
      provide: PUBLIC_BRANCH_MENU_ITEM_LOOKUP,
      useClass: PrismaPublicBranchMenuItemLookupRepository,
    },
    {
      provide: PROMOTION_MENU_TARGET_LOOKUP,
      useClass: PrismaPromotionMenuTargetLookupRepository,
    },
  ],
  exports: [PUBLIC_BRANCH_MENU_ITEM_LOOKUP, PROMOTION_MENU_TARGET_LOOKUP],
})
export class MenuModule {}
