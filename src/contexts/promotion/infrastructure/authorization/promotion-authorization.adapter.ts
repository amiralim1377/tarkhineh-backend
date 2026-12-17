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
  PromotionAuthorizationPort,
  PromotionResourceAuthorizationInput,
  PromotionResourceDomain,
} from '../../application/ports/promotion-authorization.port.js';

const PERMISSION_MAP: Record<
  'ORGANIZATION' | 'BRANCH',
  Record<PromotionResourceDomain, Record<'READ' | 'MANAGE', PermissionCode>>
> = {
  ORGANIZATION: {
    CAMPAIGN: {
      READ: PERMISSION_CODE.ORGANIZATION_CAMPAIGNS_READ,
      MANAGE: PERMISSION_CODE.ORGANIZATION_CAMPAIGNS_MANAGE,
    },
    PROMOTION: {
      READ: PERMISSION_CODE.ORGANIZATION_PROMOTIONS_READ,
      MANAGE: PERMISSION_CODE.ORGANIZATION_PROMOTIONS_MANAGE,
    },
    COUPON: {
      READ: PERMISSION_CODE.ORGANIZATION_COUPONS_READ,
      MANAGE: PERMISSION_CODE.ORGANIZATION_COUPONS_MANAGE,
    },
  },
  BRANCH: {
    CAMPAIGN: {
      READ: PERMISSION_CODE.BRANCH_CAMPAIGNS_READ,
      MANAGE: PERMISSION_CODE.BRANCH_CAMPAIGNS_MANAGE,
    },
    PROMOTION: {
      READ: PERMISSION_CODE.BRANCH_PROMOTIONS_READ,
      MANAGE: PERMISSION_CODE.BRANCH_PROMOTIONS_MANAGE,
    },
    COUPON: {
      READ: PERMISSION_CODE.BRANCH_COUPONS_READ,
      MANAGE: PERMISSION_CODE.BRANCH_COUPONS_MANAGE,
    },
  },
};

@Injectable()
export class PromotionAuthorizationAdapter
  implements PromotionAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorizationService: AccessControlAuthorization,
  ) {}

  async canReadResource(
    input: PromotionResourceAuthorizationInput,
  ): Promise<boolean> {
    return this.checkPermission('READ', input);
  }

  async canManageResource(
    input: PromotionResourceAuthorizationInput,
  ): Promise<boolean> {
    return this.checkPermission('MANAGE', input);
  }

  private async checkPermission(
    action: 'READ' | 'MANAGE',
    input: PromotionResourceAuthorizationInput,
  ): Promise<boolean> {
    const scope = input.ownerBranchId ? 'BRANCH' : 'ORGANIZATION';
    const permissionCode = PERMISSION_MAP[scope][input.resource][action];

    const decision = await this.authorizationService.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode,
      ...(input.ownerBranchId ? { branchId: input.ownerBranchId } : {}),
    });

    return decision.allowed;
  }
}
