import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { BranchMenuItemPriceOverrideAuthorizationPort } from '../../application/ports/branch-menu-item-price-override-authorization.port.js';

@Injectable()
export class BranchMenuItemPriceOverrideAuthorizationAdapter implements BranchMenuItemPriceOverrideAuthorizationPort {
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canChangeBranchMenuItemPriceOverride(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    // 1. Check Organization-level permission.
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode:
        PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_PRICE_OVERRIDE_MANAGE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    // 2. Check permission for the exact target branch.
    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_MENU_ITEMS_PRICE_OVERRIDE_MANAGE,
      branchId: input.branchId,
    });

    return branchPermission.allowed;
  }
}
