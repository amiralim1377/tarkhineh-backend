import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  BRANCH_MENU_ITEM_READ_PORT,
  type BranchMenuItemReadPort,
} from '../../ports/branch-menu-item-read.port.js';
import {
  BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT,
  type BranchMenuItemReadAuthorizationPort,
} from '../../ports/branch-menu-item-read-authorization.port.js';
import { BranchMenuItemActorRequiredError } from '../../errors/branch-menu-item-actor-required.error.js';
import { BranchMenuItemForbiddenError } from '../../errors/branch-menu-item-forbidden.error.js';
import { BranchMenuItemNotFoundError } from '../../errors/branch-menu-item-not-found.error.js';
import {
  GetBranchMenuItemByIdQuery,
  type GetBranchMenuItemByIdResult,
} from './get-branch-menu-item-by-id.query.js';

@QueryHandler(GetBranchMenuItemByIdQuery)
export class GetBranchMenuItemByIdHandler implements IQueryHandler<
  GetBranchMenuItemByIdQuery,
  GetBranchMenuItemByIdResult
> {
  constructor(
    @Inject(BRANCH_MENU_ITEM_READ_PORT)
    private readonly branchMenuItemReadPort: BranchMenuItemReadPort,
    @Inject(BRANCH_MENU_ITEM_READ_AUTHORIZATION_PORT)
    private readonly branchMenuItemReadAuthorizationPort: BranchMenuItemReadAuthorizationPort,
  ) {}

  async execute(
    query: GetBranchMenuItemByIdQuery,
  ): Promise<GetBranchMenuItemByIdResult> {
    const actorUserId = query.input.actorUserId?.trim();

    const { organizationId, branchId, branchMenuItemId } = query.input;

    // 1. Validate actor.
    if (!actorUserId) {
      throw new BranchMenuItemActorRequiredError();
    }

    // 2. Retrieve BranchMenuItem.
    const branchMenuItem = await this.branchMenuItemReadPort.findById({
      organizationId,
      branchId,
      branchMenuItemId,
    });

    if (!branchMenuItem) {
      throw new BranchMenuItemNotFoundError(
        organizationId,
        branchId,
        branchMenuItemId,
      );
    }

    // 3. Check authorization using persisted ownership information.
    const isAuthorized =
      await this.branchMenuItemReadAuthorizationPort.canReadBranchMenuItem({
        actorUserId,
        organizationId: branchMenuItem.organizationId,
        branchId: branchMenuItem.branchId,
      });

    if (!isAuthorized) {
      throw new BranchMenuItemForbiddenError();
    }

    // 4. Return the requested read model.
    return branchMenuItem;
  }
}
