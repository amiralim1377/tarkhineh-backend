import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { OrganizationMemberManagementAuthorizationPort } from '../../application/ports/organization-member-management-authorization.port.js';

@Injectable()
export class AccessControlOrganizationMemberManagementAuthorizationAdapter
  implements OrganizationMemberManagementAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canReadOrganizationMembers(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean> {
    const decision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MEMBERS_READ,
    });

    return decision.allowed;
  }

  async canUpdateOrganizationMember(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean> {
    const decision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MEMBERS_UPDATE,
    });

    return decision.allowed;
  }

  async canRemoveOrganizationMember(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean> {
    const decision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_MEMBERS_REMOVE,
    });

    return decision.allowed;
  }
}
