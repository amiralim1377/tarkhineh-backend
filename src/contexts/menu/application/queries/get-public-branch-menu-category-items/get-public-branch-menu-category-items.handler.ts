import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';

import {
  PUBLIC_MENU_READ_PORT,
  type PublicMenuReadPort,
} from '../../ports/public-menu-read.port.js';

import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';

import {
  GetPublicBranchMenuCategoryItemsQuery,
  type GetPublicBranchMenuCategoryItemsResult,
} from './get-public-branch-menu-category-items.query.js';

@QueryHandler(GetPublicBranchMenuCategoryItemsQuery)
export class GetPublicBranchMenuCategoryItemsHandler
  implements
    IQueryHandler<
      GetPublicBranchMenuCategoryItemsQuery,
      GetPublicBranchMenuCategoryItemsResult
    >
{
  constructor(
    @Inject(PUBLIC_MENU_READ_PORT)
    private readonly publicMenuReadPort: PublicMenuReadPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: GetPublicBranchMenuCategoryItemsQuery,
  ): Promise<GetPublicBranchMenuCategoryItemsResult> {
    const {
      organizationId,
      branchId,
      branchMenuCategoryId,
      page,
      pageSize,
    } = query.input;

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const result =
      await this.publicMenuReadPort.findVisibleCategoryItemsPage({
        organizationId,
        branchId,
        branchMenuCategoryId,
        offset: pagination.offset,
        limit: pagination.pageSize,
      });

    return this.paginationProvider.createPaginatedResult({
      items: result.items,
      totalItems: result.totalItems,
      pagination,
    });
  }
}
