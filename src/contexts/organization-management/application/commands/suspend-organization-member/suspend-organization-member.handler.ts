import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUpdateForbiddenError } from '../../errors/organization-member-update-forbidden.error.js';
import { OrganizationMembershipInvalidTransitionError } from '../../errors/organization-membership-invalid-transition.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationOwnerMembershipProtectedError } from '../../errors/organization-owner-membership-protected.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
  type OrganizationMemberManagementAuthorizationPort,
} from '../../ports/organization-member-management-authorization.port.js';
import {
  ORGANIZATION_MEMBERSHIP_PORT,
  type OrganizationMembershipPort,
} from '../../ports/organization-membership.port.js';
import {
  ORGANIZATION_REPOSITORY_PORT,
  type OrganizationRepository,
} from '../../ports/organization-repository.port.js';
import {
  SuspendOrganizationMemberCommand,
  type SuspendOrganizationMemberResult,
} from './suspend-organization-member.command.js';

@CommandHandler(SuspendOrganizationMemberCommand)
export class SuspendOrganizationMemberHandler implements ICommandHandler<
  SuspendOrganizationMemberCommand,
  SuspendOrganizationMemberResult
> {
  constructor(
    @Inject(ORGANIZATION_MEMBERSHIP_PORT)
    private readonly membershipRepository: OrganizationMembershipPort,
    @Inject(ORGANIZATION_REPOSITORY_PORT)
    private readonly organizationRepository: OrganizationRepository,
    @Inject(ORGANIZATION_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly memberManagementAuthorization: OrganizationMemberManagementAuthorizationPort,
  ) {}

  async execute(
    command: SuspendOrganizationMemberCommand,
  ): Promise<SuspendOrganizationMemberResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();
    const membershipId = command.membershipId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organization =
      await this.organizationRepository.findById(organizationId);

    if (!organization) {
      throw new OrganizationNotFoundError(organizationId);
    }

    if (!organization.isActive()) {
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
      throw new OrganizationMembershipNotFoundError(
        organizationId,
        membershipId,
      );
    }

    if (organization.isOwnedBy(membership.userId)) {
      throw new OrganizationOwnerMembershipProtectedError();
    }

    if (membership.isSuspended()) {
      return {
        organizationMembershipId: membership.id,
      };
    }

    if (!membership.isActive()) {
      throw new OrganizationMembershipInvalidTransitionError(
        'Only active organization memberships can be suspended.',
      );
    }

    if (membership.suspend()) {
      await this.membershipRepository.update(membership);
    }

    return {
      organizationMembershipId: membership.id,
    };
  }
}
