import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { BranchMenuCategoryCreationAuthorizationPort } from '../../application/ports/branch-menu-category-creation-authorization.port.js';

@Injectable()
export class BranchMenuCategoryCreationAuthorizationAdapter implements BranchMenuCategoryCreationAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canCreateBranchMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_CREATE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_ASSIGN,
      branchId: input.branchId,
    });

    return branchPermission.allowed;
  }
}
