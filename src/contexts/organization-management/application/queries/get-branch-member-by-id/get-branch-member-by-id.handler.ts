import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { BranchMembersReadForbiddenError } from '../../errors/branch-members-read-forbidden.error.js';
import { BranchMembershipNotFoundError } from '../../errors/branch-membership-not-found.error.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import {
  BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT,
  type BranchMemberManagementAuthorizationPort,
} from '../../ports/branch-member-management-authorization.port.js';
import {
  BRANCH_MEMBERSHIP_READ_PORT,
  type BranchMembershipReadPort,
} from '../../ports/branch-membership-read.port.js';
import {
  BRANCH_REPOSITORY_PORT,
  type BranchRepository,
} from '../../ports/branch-repository.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import type { BranchMembershipReadModel } from '../../read-models/branch-membership.read-model.js';
import { GetBranchMemberByIdQuery } from './get-branch-member-by-id.query.js';

@QueryHandler(GetBranchMemberByIdQuery)
export class GetBranchMemberByIdHandler implements IQueryHandler<
  GetBranchMemberByIdQuery,
  BranchMembershipReadModel
> {
  constructor(
    @Inject(BRANCH_MEMBERSHIP_READ_PORT)
    private readonly branchMembershipReadPort: BranchMembershipReadPort,
    @Inject(BRANCH_REPOSITORY_PORT)
    private readonly branchRepository: BranchRepository,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_MEMBER_MANAGEMENT_AUTHORIZATION_PORT)
    private readonly branchMemberManagementAuthorization: BranchMemberManagementAuthorizationPort,
  ) {}

  async execute(
    query: GetBranchMemberByIdQuery,
  ): Promise<BranchMembershipReadModel> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();
    const branchId = query.input.branchId.trim();
    const membershipId = query.input.membershipId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organizationStatus =
      await this.organizationLookup.findStatusById(organizationId);

    if (organizationStatus === null) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized =
      await this.branchMemberManagementAuthorization.canReadBranchMembers({
        actorUserId,
        organizationId,
        branchId,
      });

    if (!isAuthorized) {
      throw new BranchMembersReadForbiddenError();
    }

    const branch = await this.branchRepository.findById(
      organizationId,
      branchId,
    );

    if (!branch) {
      throw new BranchNotFoundError(organizationId, branchId);
    }

    const membership = await this.branchMembershipReadPort.findById(
      organizationId,
      branchId,
      membershipId,
    );

    if (!membership) {
      throw new BranchMembershipNotFoundError(
        organizationId,
        branchId,
        membershipId,
      );
    }

    return membership;
  }
}
