import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { BranchMenuCategoryUpdateAuthorizationPort } from '../../application/ports/branch-menu-category-update-authorization.port.js';

@Injectable()
export class BranchMenuCategoryUpdateAuthorizationAdapter implements BranchMenuCategoryUpdateAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canChangeBranchMenuCategoryDisplayOrder(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    // 1. Check Organization-level permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode:
        PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_DISPLAY_ORDER_MANAGE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Check permission for the exact target branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode:
        PERMISSION_CODE.BRANCH_MENU_CATEGORIES_DISPLAY_ORDER_MANAGE,
      branchId: input.branchId,
    });

    return branchPermission.allowed;
  }
}
