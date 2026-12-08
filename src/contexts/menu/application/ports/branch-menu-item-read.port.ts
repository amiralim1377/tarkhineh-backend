import type { BranchMenuItemReadModel } from '../queries/branch-menu-item.read-model.js';
import type { BranchMenuItemStatus } from '../../domain/types/branch-menu-item-status.js';
import type { BranchMenuItemAvailability } from '../../domain/types/branch-menu-item-availability.js';

export const BRANCH_MENU_ITEM_READ_PORT = Symbol('BRANCH_MENU_ITEM_READ_PORT');

export interface FindBranchMenuItemByIdInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
}

export interface BranchMenuItemReadFilters {
  readonly organizationId: string;
  readonly branchId: string;

  /**
   * Filter by BranchMenuItem status.
   */
  readonly status?: BranchMenuItemStatus;

  /**
   * Filter by BranchMenuItem availability.
   */
  readonly availability?: BranchMenuItemAvailability;

  /**
   * Search in Persian and English MenuItem names.
   */
  readonly search?: string;
}

export interface FindBranchMenuItemsPageInput extends BranchMenuItemReadFilters {
  readonly offset: number;
  readonly limit: number;
}

export interface BranchMenuItemReadPage {
  readonly items: readonly BranchMenuItemReadModel[];
  readonly totalItems: number;
}

export interface BranchMenuItemReadPort {
  findById(
    input: FindBranchMenuItemByIdInput,
  ): Promise<BranchMenuItemReadModel | null>;

  findPage(
    input: FindBranchMenuItemsPageInput,
  ): Promise<BranchMenuItemReadPage>;
}
