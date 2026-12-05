import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { MenuItemBasePriceAuthorizationPort } from '../../application/ports/menu-item-base-price-authorization.port.js';

@Injectable()
export class MenuItemBasePriceAuthorizationAdapter implements MenuItemBasePriceAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canChangeMenuItemBasePrice(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean> {
    // 1. Check Organization-level permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_BASE_PRICE_CHANGE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Organization-owned items require
    // Organization-level permission.
    if (!input.ownerBranchId) {
      return false;
    }

    // 3. Check permission for the exact owning branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_ITEMS_BASE_PRICE_CHANGE,
      branchId: input.ownerBranchId,
    });

    return branchPermission.allowed;
  }
}
