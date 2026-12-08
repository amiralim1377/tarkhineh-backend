import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuCategoryReadAuthorizationPort } from '../../application/ports/menu-category-read-authorization.port.js';

@Injectable()
export class MenuCategoryReadAuthorizationAdapter implements MenuCategoryReadAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    // 1. Check Organization-level permission.
    const organizationPermission = await this.hasOrganizationReadPermission(
      input.actorUserId,
      input.organizationId,
    );

    if (organizationPermission) {
      return true;
    }

    // 2. Organization-owned categories cannot use Branch permissions.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Check permission for the exact owning branch.
    return this.hasBranchReadPermission(
      input.actorUserId,
      input.organizationId,
      input.ownerBranchId,
    );
  }

  async canReadMenuCategories(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId?: string | null;
  }): Promise<boolean> {
    // 1. Check Organization-level permission.
    const organizationPermission = await this.hasOrganizationReadPermission(
      input.actorUserId,
      input.organizationId,
    );

    if (organizationPermission) {
      return true;
    }

    // 2. Broad or organization-owned queries require
    // Organization-level permission.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Branch-level permission only grants access
    // to the exact requested branch.
    return this.hasBranchReadPermission(
      input.actorUserId,
      input.organizationId,
      input.ownerBranchId,
    );
  }

  private async hasOrganizationReadPermission(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean> {
    const result = await this.authorization.checkPermission({
      userId: actorUserId,
      organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_READ,
    });

    return result.allowed;
  }

  private async hasBranchReadPermission(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean> {
    const result = await this.authorization.checkPermission({
      userId: actorUserId,
      organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_CATEGORIES_READ,
      branchId,
    });

    return result.allowed;
  }
}
