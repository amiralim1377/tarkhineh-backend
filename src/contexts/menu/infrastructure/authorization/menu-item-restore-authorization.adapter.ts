import { Inject, Injectable } from '@nestjs/common';

import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';

import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';

import type { MenuItemRestoreAuthorizationPort } from '../../application/ports/menu-item-restore-authorization.port.js';

@Injectable()
export class MenuItemRestoreAuthorizationAdapter implements MenuItemRestoreAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canRestoreMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    // 1. Check organization-level permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_RESTORE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Organization-owned items require organization permission.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Check permission for the exact owning branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_ITEMS_RESTORE,
      branchId: input.ownerBranchId,
    });

    return branchPermission.allowed;
  }
}
