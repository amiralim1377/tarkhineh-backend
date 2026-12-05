import type { MenuItemReadModel } from '../queries/menu-item.read-model.js';
import type { MenuItemStatus } from '../../domain/types/menu-item-status.js';

export const MENU_ITEM_READ_PORT = Symbol('MENU_ITEM_READ_PORT');

export interface FindMenuItemByIdInput {
  readonly organizationId: string;
  readonly menuItemId: string;
}

export interface MenuItemReadFilters {
  readonly organizationId: string;

  /**
   * undefined: Do not filter by branch ownership.
   * null: Return organization-owned menu items only.
   * string: Return menu items owned by the specified branch.
   */
  readonly ownerBranchId?: string | null;

  readonly status?: MenuItemStatus;
  readonly search?: string;
}

export interface FindMenuItemsPageInput extends MenuItemReadFilters {
  readonly offset: number;
  readonly limit: number;
}

export interface MenuItemReadPage {
  readonly items: readonly MenuItemReadModel[];
  readonly totalItems: number;
}

export interface MenuItemReadPort {
  findById(input: FindMenuItemByIdInput): Promise<MenuItemReadModel | null>;

  findPage(input: FindMenuItemsPageInput): Promise<MenuItemReadPage>;
}
