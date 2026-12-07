import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';

import {
  PUBLIC_MENU_READ_PORT,
  type PublicMenuReadPort,
} from '../../ports/public-menu-read.port.js';

import {
  GetPublicBranchMenuQuery,
  type GetPublicBranchMenuResult,
} from './get-public-branch-menu.query.js';

@QueryHandler(GetPublicBranchMenuQuery)
export class GetPublicBranchMenuHandler
  implements IQueryHandler<GetPublicBranchMenuQuery, GetPublicBranchMenuResult>
{
  constructor(
    @Inject(PUBLIC_MENU_READ_PORT)
    private readonly publicMenuReadPort: PublicMenuReadPort,
  ) {}

  async execute(
    query: GetPublicBranchMenuQuery,
  ): Promise<GetPublicBranchMenuResult> {
    const { organizationId, branchId } = query.input;

    const categories =
      await this.publicMenuReadPort.findVisibleCategories({
        organizationId,
        branchId,
      });

    return {
      branchId,
      categories,
    };
  }
}
