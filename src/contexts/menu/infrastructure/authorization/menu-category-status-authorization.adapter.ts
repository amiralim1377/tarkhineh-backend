import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuCategoryStatusAuthorizationPort } from '../../application/ports/menu-category-status-authorization.port.js';

@Injectable()
export class MenuCategoryStatusAuthorizationAdapter implements MenuCategoryStatusAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canManageMenuCategoryStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    // 1. Check organization-level permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode:
        PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_STATUS_MANAGE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Organization-level permission was denied.
    // If the category is not branch-owned, branch permission cannot apply.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Check permission for the category's owning branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_CATEGORIES_STATUS_MANAGE,
      branchId: input.ownerBranchId,
    });

    return branchPermission.allowed;
  }
}
