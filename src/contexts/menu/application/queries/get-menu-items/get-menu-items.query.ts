import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { MenuItemStatus } from '../../../domain/types/menu-item-status.js';
import type { MenuItemReadModel } from '../menu-item.read-model.js';

export interface GetMenuItemsQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly ownerBranchId?: string | null;
  readonly status?: MenuItemStatus;
  readonly search?: string;
}

export type GetMenuItemsResult = PaginatedResult<MenuItemReadModel>;

export class GetMenuItemsQuery extends Query<GetMenuItemsResult> {
  constructor(public readonly input: GetMenuItemsQueryInput) {
    super();
  }
}
