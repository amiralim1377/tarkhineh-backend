import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { BranchInactiveError } from '../../errors/branch-inactive.error.js';
import { BranchMemberUpdateForbiddenError } from '../../errors/branch-member-update-forbidden.error.js';
import { BranchMembershipInvalidTransitionError } from '../../errors/branch-membership-invalid-transition.error.js';
import { BranchMembershipNotFoundError } from '../../errors/branch-membership-not-found.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMembershipNotActiveError } from '../../errors/organization-membership-not-active.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
  type BranchMemberManagementAuthorizationPort,
} from '../../ports/branch-member-management-authorization.port.js';
import {
  BRANCH_MEMBERSHIP_PORT,
  type BranchMembershipPort,
} from '../../ports/branch-membership.port.js';
import {
  BRANCH_REPOSITORY_PORT,
  type BranchRepository,
} from '../../ports/branch-repository.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  ORGANIZATION_MEMBERSHIP_PORT,
  type OrganizationMembershipPort,
} from '../../ports/organization-membership.port.js';
import {
  ActivateBranchMemberCommand,
  type ActivateBranchMemberResult,
} from './activate-branch-member.command.js';

@CommandHandler(ActivateBranchMemberCommand)
export class ActivateBranchMemberHandler implements ICommandHandler<
  ActivateBranchMemberCommand,
  ActivateBranchMemberResult
> {
  constructor(
    @Inject(BRANCH_MEMBERSHIP_PORT)
    private readonly branchMembershipRepository: BranchMembershipPort,
    @Inject(ORGANIZATION_MEMBERSHIP_PORT)
    private readonly organizationMembershipRepository: OrganizationMembershipPort,
    @Inject(BRANCH_REPOSITORY_PORT)
    private readonly branchRepository: BranchRepository,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly branchMemberManagementAuthorization: BranchMemberManagementAuthorizationPort,
  ) {}

  async execute(
    command: ActivateBranchMemberCommand,
  ): Promise<ActivateBranchMemberResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();
    const branchId = command.branchId.trim();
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

    const branch = await this.branchRepository.findById(
      organizationId,
      branchId,
    );

    if (!branch) {
      throw new BranchNotFoundError(organizationId, branchId);
    }

    if (!branch.isActive()) {
      throw new BranchInactiveError();
    }

    const isAuthorized =
      await this.branchMemberManagementAuthorization.canManageBranchMemberStatus(
        {
          actorUserId,
          organizationId,
          branchId,
        },
      );

    if (!isAuthorized) {
      throw new BranchMemberUpdateForbiddenError();
    }

    const branchMembership = await this.branchMembershipRepository.findById(
      organizationId,
      membershipId,
    );

    if (!branchMembership || branchMembership.branchId !== branchId) {
      throw new BranchMembershipNotFoundError(
        organizationId,
        branchId,
        membershipId,
      );
    }

    if (branchMembership.isActive()) {
      return {
        branchMembershipId: branchMembership.id,
      };
    }

    if (branchMembership.isRemoved()) {
      throw new BranchMembershipInvalidTransitionError(
        'A removed branch membership cannot be reactivated.',
      );
    }

    const organizationMembership =
      await this.organizationMembershipRepository.findById(
        organizationId,
        branchMembership.organizationMembershipId,
      );

    if (!organizationMembership || !organizationMembership.isActive()) {
      throw new OrganizationMembershipNotActiveError();
    }

    if (branchMembership.activate()) {
      await this.branchMembershipRepository.update(branchMembership);
    }

    return {
      branchMembershipId: branchMembership.id,
    };
  }
}
