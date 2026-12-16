import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type {
  PricingPolicyAuthorizationInput,
  PricingPolicyAuthorizationPort,
} from '../../application/ports/pricing-policy-authorization.port.js';

@Injectable()
export class PricingPolicyAuthorizationAdapter
  implements PricingPolicyAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadBranchPricingPolicy(
    input: PricingPolicyAuthorizationInput,
  ): Promise<boolean> {
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_PRICING_POLICY_READ,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_PRICING_POLICY_READ,
      branchId: input.branchId,
    });

    return branchPermission.allowed;
  }

  async canManageBranchPricingPolicy(
    input: PricingPolicyAuthorizationInput,
  ): Promise<boolean> {
    const organizationPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_PRICING_POLICY_MANAGE,
    });

    if (organizationPermission.allowed) {
      return true;
    }

    const branchPermission = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.BRANCH_PRICING_POLICY_MANAGE,
      branchId: input.branchId,
    });

    return branchPermission.allowed;
  }
}
