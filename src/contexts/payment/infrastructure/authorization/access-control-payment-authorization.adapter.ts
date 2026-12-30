import { Inject, Injectable } from '@nestjs/common';

import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import {
  PERMISSION_CODE,
  type PermissionCode,
} from '../../../access-control/contracts/permission-codes.contract.js';
import type { PaymentAuthorizationPort } from '../../application/ports/payment-supporting.ports.js';

interface PermissionCheck {
  readonly permissionCode: PermissionCode;
  readonly branchId?: string;
}

@Injectable()
export class AccessControlPaymentAuthorizationAdapter
  implements PaymentAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  canReadOrganizationPayments(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean> {
    return this.hasAny(actorUserId, organizationId, [
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_READ },
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_MANAGE },
    ]);
  }

  canManageOrganizationPayments(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean> {
    return this.hasAny(actorUserId, organizationId, [
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_MANAGE },
    ]);
  }

  canReadBranchPayments(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean> {
    return this.hasAny(actorUserId, organizationId, [
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_READ },
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_MANAGE },
      { permissionCode: PERMISSION_CODE.BRANCH_PAYMENTS_READ, branchId },
      {
        permissionCode: PERMISSION_CODE.BRANCH_PAYMENTS_ROUTING_MANAGE,
        branchId,
      },
    ]);
  }

  canManageBranchRouting(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean> {
    return this.hasAny(actorUserId, organizationId, [
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_MANAGE },
      {
        permissionCode: PERMISSION_CODE.BRANCH_PAYMENTS_ROUTING_MANAGE,
        branchId,
      },
    ]);
  }

  canRequestRefund(
    actorUserId: string,
    organizationId: string,
    branchId: string,
  ): Promise<boolean> {
    return this.hasAny(actorUserId, organizationId, [
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_REFUNDS_REQUEST },
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_REFUNDS_APPROVE },
      {
        permissionCode: PERMISSION_CODE.BRANCH_PAYMENTS_REFUNDS_REQUEST,
        branchId,
      },
    ]);
  }

  canApproveRefund(
    actorUserId: string,
    organizationId: string,
  ): Promise<boolean> {
    return this.hasAny(actorUserId, organizationId, [
      { permissionCode: PERMISSION_CODE.ORGANIZATION_PAYMENTS_REFUNDS_APPROVE },
    ]);
  }

  private async hasAny(
    userId: string,
    organizationId: string,
    checks: readonly PermissionCheck[],
  ): Promise<boolean> {
    for (const check of checks) {
      const result = await this.authorization.checkPermission({
        userId,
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
