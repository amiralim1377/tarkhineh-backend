import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../domain/types/membership-invitation-scope.js';
import { MembershipInvitationExpiredError } from '../../errors/membership-invitation-expired.error.js';
import { MembershipInvitationNotFoundError } from '../../errors/membership-invitation-not-found.error.js';
import { MembershipInvitationNotPendingError } from '../../errors/membership-invitation-not-pending.error.js';
import { MembershipInvitationRevocationForbiddenError } from '../../errors/membership-invitation-revocation-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  MEMBERSHIP_INVITATION_AUTHORIZATION_PORT,
  type MembershipInvitationAuthorizationPort,
} from '../../ports/membership-invitation-authorization.port.js';
import {
  MEMBERSHIP_INVITATION_PORT,
  type MembershipInvitationPort,
} from '../../ports/membership-invitation.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  RevokeMembershipInvitationCommand,
  type RevokeMembershipInvitationResult,
} from './revoke-membership-invitation.command.js';

@CommandHandler(RevokeMembershipInvitationCommand)
export class RevokeMembershipInvitationHandler
  implements
    ICommandHandler<
      RevokeMembershipInvitationCommand,
      RevokeMembershipInvitationResult
    >
{
  constructor(
    @Inject(MEMBERSHIP_INVITATION_PORT)
    private readonly invitationRepository: MembershipInvitationPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(MEMBERSHIP_INVITATION_AUTHORIZATION_PORT)
    private readonly invitationAuthorization: MembershipInvitationAuthorizationPort,
  ) {}

  async execute(
    command: RevokeMembershipInvitationCommand,
  ): Promise<RevokeMembershipInvitationResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();
    const invitationId = command.invitationId.trim();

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

    const invitation = await this.invitationRepository.findById(
      organizationId,
      invitationId,
    );

    if (!invitation) {
      throw new MembershipInvitationNotFoundError();
    }

    const isAuthorized =
      invitation.scope === MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION
        ? await this.invitationAuthorization.canRevokeMembershipInvitation({
            actorUserId,
            organizationId,
            scope: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
          })
        : await this.invitationAuthorization.canRevokeMembershipInvitation({
            actorUserId,
            organizationId,
            scope: MEMBERSHIP_INVITATION_SCOPE.BRANCH,
            branchId: invitation.branchId!,
          });

    if (!isAuthorized) {
      throw new MembershipInvitationRevocationForbiddenError();
    }

    if (invitation.isRevoked()) {
      return {
        membershipInvitationId: invitation.id,
      };
    }

    if (invitation.isExpired()) {
      throw new MembershipInvitationExpiredError();
    }

    if (!invitation.isPending()) {
      throw new MembershipInvitationNotPendingError();
    }

    if (invitation.hasExpired()) {
      if (invitation.expire()) {
        await this.invitationRepository.update(invitation);
      }

      throw new MembershipInvitationExpiredError();
    }

    if (invitation.revoke()) {
      await this.invitationRepository.update(invitation);
    }

    return {
      membershipInvitationId: invitation.id,
    };
  }
}
