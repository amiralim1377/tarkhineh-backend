import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { BranchReadAuthorizationPort } from '../../application/ports/branch-read-authorization.port.js';

@Injectable()
export class AccessControlBranchReadAuthorizationAdapter
  implements BranchReadAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadBranches(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean> {
    const decision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_BRANCHES_READ,
    });

    return decision.allowed;
  }

  async canReadBranch(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    const organizationDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_BRANCHES_READ,
    });

    if (organizationDecision.allowed) {
      return true;
    }

    const branchDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      branchId: input.branchId,
      permissionCode: PERMISSION_CODE.BRANCH_DASHBOARD_READ,
    });

    return branchDecision.allowed;
  }
}
