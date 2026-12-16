import { Inject, Injectable } from '@nestjs/common';
import {
  ACCESS_CONTROL_AUTHORIZATION,
  type AccessControlAuthorization,
} from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import type { OrganizationUpdateAuthorizationPort } from '../../application/ports/organization-update-authorization.port.js';

@Injectable()
export class AccessControlOrganizationUpdateAuthorizationAdapter
  implements OrganizationUpdateAuthorizationPort
{
  constructor(
    @Inject(ACCESS_CONTROL_AUTHORIZATION)
    private readonly authorization: AccessControlAuthorization,
  ) {}

  async canUpdateOrganization(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
  }): Promise<boolean> {
    const decision = await this.authorization.checkPermission({
      userId: input.actorUserId,
      organizationId: input.organizationId,
      permissionCode: PERMISSION_CODE.ORGANIZATION_UPDATE,
    });

    return decision.allowed;
  }
}
