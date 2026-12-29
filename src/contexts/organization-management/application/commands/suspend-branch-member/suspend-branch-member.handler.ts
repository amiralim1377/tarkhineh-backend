import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { BranchMemberUpdateForbiddenError } from '../../errors/branch-member-update-forbidden.error.js';
import { BranchMembershipInvalidTransitionError } from '../../errors/branch-membership-invalid-transition.error.js';
import { BranchMembershipNotFoundError } from '../../errors/branch-membership-not-found.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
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
  SuspendBranchMemberCommand,
  type SuspendBranchMemberResult,
} from './suspend-branch-member.command.js';

@CommandHandler(SuspendBranchMemberCommand)
export class SuspendBranchMemberHandler implements ICommandHandler<
  SuspendBranchMemberCommand,
  SuspendBranchMemberResult
> {
  constructor(
    @Inject(BRANCH_MEMBERSHIP_PORT)
    private readonly branchMembershipRepository: BranchMembershipPort,
    @Inject(BRANCH_REPOSITORY_PORT)
    private readonly branchRepository: BranchRepository,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly branchMemberManagementAuthorization: BranchMemberManagementAuthorizationPort,
  ) {}

  async execute(
    command: SuspendBranchMemberCommand,
  ): Promise<SuspendBranchMemberResult> {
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

    if (branchMembership.isSuspended()) {
      return {
        branchMembershipId: branchMembership.id,
      };
    }

    if (!branchMembership.isActive()) {
      throw new BranchMembershipInvalidTransitionError(
        'Only active branch memberships can be suspended.',
      );
    }

    if (branchMembership.suspend()) {
      await this.branchMembershipRepository.update(branchMembership);
    }

    return {
      branchMembershipId: branchMembership.id,
    };
  }
}
