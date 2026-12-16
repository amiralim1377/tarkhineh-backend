import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { BranchMemberManagementAuthorizationPort } from '../../application/ports/branch-member-management-authorization.port.js';

@Injectable()
export class AccessControlBranchMemberManagementAuthorizationAdapter
  implements BranchMemberManagementAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadBranchMembers(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    const orgDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MEMBERS_READ,
    });

    if (orgDecision.allowed) {
      return true;
    }

    const branchDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      branchId: input.branchId,
      permissionCode: PERMISSION_CODE.BRANCH_STAFF_READ,
    });

    return branchDecision.allowed;
  }

  async canManageBranchMemberStatus(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    const orgDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MEMBERS_UPDATE,
    });

    if (orgDecision.allowed) {
      return true;
    }

    const branchDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      branchId: input.branchId,
      permissionCode: PERMISSION_CODE.BRANCH_STAFF_SUSPEND,
    });

    return branchDecision.allowed;
  }

  async canRemoveBranchMember(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly branchId: string;
  }): Promise<boolean> {
    const orgDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MEMBERS_REMOVE,
    });

    if (orgDecision.allowed) {
      return true;
    }

    const branchDecision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      branchId: input.branchId,
      permissionCode: PERMISSION_CODE.BRANCH_STAFF_REMOVE,
    });

    return branchDecision.allowed;
  }
}
