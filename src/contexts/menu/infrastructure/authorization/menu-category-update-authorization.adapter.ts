import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuCategoryUpdateAuthorizationPort } from '../../application/ports/menu-category-update-authorization.port.js';

@Injectable()
export class MenuCategoryUpdateAuthorizationAdapter implements MenuCategoryUpdateAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canUpdateMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    // 1. Check Organization-level permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_UPDATE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Organization-owned categories cannot use Branch permissions.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Check Branch-level permission in the exact owning branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_CATEGORIES_UPDATE,
      branchId: input.ownerBranchId,
    });

    return branchPermission.allowed;
  }
}
