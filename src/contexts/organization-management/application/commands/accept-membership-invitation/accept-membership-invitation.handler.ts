import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  SECURE_TOKEN_FACTORY,
  type SecureTokenFactory,
} from '../../../../../shared/application/ports/secure-token-factory.port.js';
import { UniqueId } from '../../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  MEMBERSHIP_STATUS,
  ORGANIZATION_STATUS,
} from '../../../contracts/lifecycle-status.contract.js';
import { BranchMembership } from '../../../domain/entities/branch-membership.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { MEMBERSHIP_INVITATION_SCOPE } from '../../../domain/types/membership-invitation-scope.js';
import { BranchInactiveError } from '../../errors/branch-inactive.error.js';
import { BranchMembershipInvalidTransitionError } from '../../errors/branch-membership-invalid-transition.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { MembershipInvitationEmailMismatchError } from '../../errors/membership-invitation-email-mismatch.error.js';
import { MembershipInvitationExpiredError } from '../../errors/membership-invitation-expired.error.js';
import { MembershipInvitationNotFoundError } from '../../errors/membership-invitation-not-found.error.js';
import { MembershipInvitationNotPendingError } from '../../errors/membership-invitation-not-pending.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationMembershipNotActiveError } from '../../errors/organization-membership-not-active.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import { UserEmailNotVerifiedError } from '../../errors/user-email-not-verified.error.js';
import {
  BRANCH_REPOSITORY,
  type BranchRepository,
} from '../../ports/branch.repository.js';
import {
  MEMBERSHIP_INVITATION_ACCEPTANCE_UNIT_OF_WORK,
  type MembershipInvitationAcceptanceUnitOfWork,
} from '../../ports/membership-invitation-acceptance-unit-of-work.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  USER_IDENTITY_READER_PORT,
  type UserIdentityReaderPort,
} from '../../ports/user-identity-reader.port.js';
import {
  AcceptMembershipInvitationCommand,
  type AcceptMembershipInvitationResult,
} from './accept-membership-invitation.command.js';

@CommandHandler(AcceptMembershipInvitationCommand)
export class AcceptMembershipInvitationHandler
  implements
    ICommandHandler<
      AcceptMembershipInvitationCommand,
      AcceptMembershipInvitationResult
    >
{
  constructor(
    @Inject(MEMBERSHIP_INVITATION_ACCEPTANCE_UNIT_OF_WORK)
    private readonly unitOfWork: MembershipInvitationAcceptanceUnitOfWork,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_REPOSITORY)
    private readonly branchRepository: BranchRepository,
    @Inject(USER_IDENTITY_READER_PORT)
    private readonly userIdentityReader: UserIdentityReaderPort,
    @Inject(SECURE_TOKEN_FACTORY)
    private readonly secureTokenFactory: SecureTokenFactory,
  ) {}

  async execute(
    command: AcceptMembershipInvitationCommand,
  ): Promise<AcceptMembershipInvitationResult> {
    const actorUserId = command.actorUserId.trim();
    const rawToken = command.token.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    if (!rawToken) {
      throw new MembershipInvitationNotFoundError();
    }

    const actor = await this.userIdentityReader.findById(actorUserId);

    if (!actor) {
      throw new OrganizationMemberUserNotFoundError();
    }

    if (actor.status !== 'ACTIVE') {
      throw new OrganizationMemberUserNotActiveError();
    }

    if (!actor.emailVerified || !actor.email) {
      throw new UserEmailNotVerifiedError();
    }

    const actorEmail = actor.email.trim().toLowerCase();
    const tokenHash = this.secureTokenFactory.hash(rawToken);
    const newOrganizationMembershipId = new UniqueId().getValue();
    const newBranchMembershipId = new UniqueId().getValue();

    return this.unitOfWork.execute(async (context) => {
      const invitation =
        await context.membershipInvitationRepository.findByTokenHash(tokenHash);

      if (!invitation) {
        throw new MembershipInvitationNotFoundError();
      }

      if (actorEmail !== invitation.email) {
        throw new MembershipInvitationEmailMismatchError();
      }

      if (invitation.isExpired()) {
        throw new MembershipInvitationExpiredError();
      }

      if (!invitation.isPending()) {
        throw new MembershipInvitationNotPendingError();
      }

      if (invitation.hasExpired()) {
        throw new MembershipInvitationExpiredError();
      }

      const organizationStatus = await this.organizationLookup.findStatusById(
        invitation.organizationId,
      );

      if (organizationStatus === null) {
        throw new OrganizationNotFoundError(invitation.organizationId);
      }

      if (organizationStatus !== ORGANIZATION_STATUS.ACTIVE) {
        throw new OrganizationSuspendedError(invitation.organizationId);
      }

      if (invitation.scope === MEMBERSHIP_INVITATION_SCOPE.BRANCH) {
        const branch = await this.branchRepository.findById(
          invitation.organizationId,
          invitation.branchId!,
        );

        if (!branch) {
          throw new BranchNotFoundError(
            invitation.organizationId,
            invitation.branchId!,
          );
        }

        if (!branch.isActive()) {
          throw new BranchInactiveError();
        }
      }

      if (!invitation.accept()) {
        throw new MembershipInvitationExpiredError();
      }

      await context.membershipInvitationRepository.update(invitation);

      let organizationMembership =
        await context.organizationMembershipRepository.findByOrganizationAndUser(
          invitation.organizationId,
          actorUserId,
        );

      if (organizationMembership) {
        if (
          organizationMembership.isRemoved() ||
          organizationMembership.isSuspended()
        ) {
          throw new OrganizationMembershipNotActiveError();
        }

        if (
          organizationMembership.isInvited() &&
          organizationMembership.activate()
        ) {
          await context.organizationMembershipRepository.update(
            organizationMembership,
          );
        }
      } else {
        organizationMembership = OrganizationMembership.create({
          id: newOrganizationMembershipId,
          organizationId: invitation.organizationId,
          userId: actorUserId,
          status: MEMBERSHIP_STATUS.ACTIVE,
        });

        await context.organizationMembershipRepository.save(
          organizationMembership,
        );
      }

      let branchMembershipId: string | null = null;

      if (invitation.scope === MEMBERSHIP_INVITATION_SCOPE.BRANCH) {
        let branchMembership =
          await context.branchMembershipRepository.findByBranchAndOrganizationMembership(
            invitation.organizationId,
            invitation.branchId!,
            organizationMembership.id,
          );

        if (branchMembership) {
          if (branchMembership.isRemoved() || branchMembership.isSuspended()) {
            throw new BranchMembershipInvalidTransitionError(
              'The existing branch membership is not eligible for activation.',
            );
          }

          if (branchMembership.isInvited() && branchMembership.activate()) {
            await context.branchMembershipRepository.update(branchMembership);
          }
        } else {
          branchMembership = BranchMembership.create({
            id: newBranchMembershipId,
            organizationId: invitation.organizationId,
            branchId: invitation.branchId!,
            organizationMembershipId: organizationMembership.id,
            status: MEMBERSHIP_STATUS.ACTIVE,
          });

          await context.branchMembershipRepository.save(branchMembership);
        }

        branchMembershipId = branchMembership.id;
      }

      return {
        organizationId: invitation.organizationId,
        branchId: invitation.branchId,
        organizationMembershipId: organizationMembership.id,
        branchMembershipId,
      };
    });
  }
}
