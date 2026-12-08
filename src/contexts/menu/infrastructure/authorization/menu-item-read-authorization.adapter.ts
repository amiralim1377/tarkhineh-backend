import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuItemReadAuthorizationPort } from '../../application/ports/menu-item-read-authorization.port.js';

@Injectable()
export class MenuItemReadAuthorizationAdapter implements MenuItemReadAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadMenuItem(input: {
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

    // 2. Organization-owned items cannot use Branch permissions.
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

  async canReadMenuItems(input: {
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

    // 3. Check permission for the exact requested branch.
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
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_READ,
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
      permissionCode: PERMISSION_CODE.BRANCH_MENU_ITEMS_READ,
      branchId,
    });

    return result.allowed;
  }
}
