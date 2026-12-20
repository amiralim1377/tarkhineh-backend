import { Inject, Injectable } from '@nestjs/common';

import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import {
  PERMISSION_CODE,
  type PermissionCode,
} from '../../../access-control/contracts/permission-codes.contract.js';
import type {
  OrderAuthorizationPort,
  OrderBranchAuthorizationInput,
  OrderOrganizationAuthorizationInput,
} from '../../application/ports/order-authorization.port.js';

interface PermissionCheck {
  readonly permissionCode: PermissionCode;
  readonly branchId?: string;
}

@Injectable()
export class AccessControlOrderAuthorizationAdapter
  implements OrderAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadOrganizationOrders(
    input: OrderOrganizationAuthorizationInput,
  ): Promise<boolean> {
    return this.hasAnyAllowedPermission(
      input.actorUserId,
      input.organizationId,
      [
        { permissionCode: PERMISSION_CODE.ORGANIZATION_ORDERS_READ },
        { permissionCode: PERMISSION_CODE.ORGANIZATION_ORDERS_MANAGE },
      ],
    );
  }

  async canReadBranchOrders(
    input: OrderBranchAuthorizationInput,
  ): Promise<boolean> {
    return this.hasAnyAllowedPermission(
      input.actorUserId,
      input.organizationId,
      [
        { permissionCode: PERMISSION_CODE.ORGANIZATION_ORDERS_READ },
        { permissionCode: PERMISSION_CODE.ORGANIZATION_ORDERS_MANAGE },
        {
          permissionCode: PERMISSION_CODE.BRANCH_ORDERS_READ,
          branchId: input.branchId,
        },
        {
          permissionCode: PERMISSION_CODE.BRANCH_ORDERS_MANAGE,
          branchId: input.branchId,
        },
      ],
    );
  }

  async canManageBranchOrders(
    input: OrderBranchAuthorizationInput,
  ): Promise<boolean> {
    return this.hasAnyAllowedPermission(
      input.actorUserId,
      input.organizationId,
      [
        { permissionCode: PERMISSION_CODE.ORGANIZATION_ORDERS_MANAGE },
        {
          permissionCode: PERMISSION_CODE.BRANCH_ORDERS_MANAGE,
          branchId: input.branchId,
        },
      ],
    );
  }

  private async hasAnyAllowedPermission(
    actorUserId: string,
    organizationId: string,
    checks: readonly PermissionCheck[],
  ): Promise<boolean> {
    for (const check of checks) {
      const result = await this.authorization.checkPermission({
        userId: actorUserId,
        organizationId,
        permissionCode: check.permissionCode,
        branchId: check.branchId,
      });
      if (result.allowed) {
        return true;
      }
    }
    return false;
  }
}
