import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  IDENTITY_ACCESS_USER_LOOKUP,
  type IdentityAccessUserLookup,
} from '../../../../identity-access/contracts/user-lookup.contract.js';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUpdateForbiddenError } from '../../errors/organization-member-update-forbidden.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationMembershipInvalidTransitionError } from '../../errors/organization-membership-invalid-transition.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
  type OrganizationMemberManagementAuthorizationPort,
} from '../../ports/organization-member-management-authorization.port.js';
import {
  ORGANIZATION_MEMBERSHIP_PORT,
  type OrganizationMembershipPort,
} from '../../ports/organization-membership.port.js';
import {
  ActivateOrganizationMemberCommand,
  type ActivateOrganizationMemberResult,
} from './activate-organization-member.command.js';

@CommandHandler(ActivateOrganizationMemberCommand)
export class ActivateOrganizationMemberHandler
  implements
    ICommandHandler<
      ActivateOrganizationMemberCommand,
      ActivateOrganizationMemberResult
    >
{
  constructor(
    @Inject(ORGANIZATION_MEMBERSHIP_PORT)
    private readonly membershipRepository: OrganizationMembershipPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly memberManagementAuthorization: OrganizationMemberManagementAuthorizationPort,
    @Inject(IDENTITY_ACCESS_USER_LOOKUP)
    private readonly userLookup: IdentityAccessUserLookup,
  ) {}

  async execute(
    command: ActivateOrganizationMemberCommand,
  ): Promise<ActivateOrganizationMemberResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();
    const membershipId = command.membershipId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organizationStatus =
      await this.organizationLookup.findStatusById(organizationId);

    if (organizationStatus === null) {
      throw new OrganizationNotFoundError(organizationId);
    }

    if (organizationStatus !== ORGANIZATION_STATUS.ACTIVE) {
      throw new OrganizationSuspendedError(organizationId);
    }

    const isAuthorized =
      await this.memberManagementAuthorization.canUpdateOrganizationMember({
        actorUserId,
        organizationId,
      });

    if (!isAuthorized) {
      throw new OrganizationMemberUpdateForbiddenError();
    }

    const membership = await this.membershipRepository.findById(
      organizationId,
      membershipId,
    );

    if (!membership) {
      throw new OrganizationMembershipNotFoundError(organizationId, membershipId);
    }

    if (membership.isActive()) {
      return {
        organizationMembershipId: membership.id,
      };
    }

    if (membership.isRemoved()) {
      throw new OrganizationMembershipInvalidTransitionError(
        'A removed organization membership cannot be reactivated.',
      );
    }

    const userStatus = await this.userLookup.findStatusById(membership.userId);

    if (userStatus === null) {
      throw new OrganizationMemberUserNotFoundError();
    }

    if (userStatus !== 'ACTIVE') {
      throw new OrganizationMemberUserNotActiveError();
    }

    if (membership.activate()) {
      await this.membershipRepository.update(membership);
    }

    return {
      organizationMembershipId: membership.id,
    };
  }
}
