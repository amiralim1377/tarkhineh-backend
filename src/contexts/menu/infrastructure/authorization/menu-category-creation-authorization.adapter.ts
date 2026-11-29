import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuCategoryCreationAuthorizationPort } from '../../application/ports/menu-category-creation-authorization.port.js';

@Injectable()
export class MenuCategoryCreationAuthorizationAdapter implements MenuCategoryCreationAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canCreateMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_CREATE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    if (!input.ownerBranchId) {
      return false;
    }

    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_CATEGORIES_CREATE,
      branchId: input.ownerBranchId,
    });

    return branchPermission.allowed;
  }
}
