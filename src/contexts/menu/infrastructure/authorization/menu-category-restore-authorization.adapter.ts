import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuCategoryRestoreAuthorizationPort } from '../../application/ports/menu-category-restore-authorization.port.js';

@Injectable()
export class MenuCategoryRestoreAuthorizationAdapter implements MenuCategoryRestoreAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canRestoreMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    // 1. Check organization-level restore permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_RESTORE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Organization permission was denied.
    // Branch permission cannot restore organization-owned categories.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Check restore permission for the owning branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_CATEGORIES_RESTORE,
      branchId: input.ownerBranchId,
    });

    return branchPermission.allowed;
  }
}
