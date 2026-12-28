import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchReadForbiddenError } from '../../errors/branch-read-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import {
  BRANCH_READ_AUTHORIZATION_PORT,
  type BranchReadAuthorizationPort,
} from '../../ports/branch-read-authorization.port.js';
import {
  BRANCH_READ_PORT,
  type BranchReadPort,
} from '../../ports/branch-read.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import type { BranchReadModel } from '../../read-models/branch.read-model.js';
import { GetBranchByIdQuery } from './get-branch-by-id.query.js';

@QueryHandler(GetBranchByIdQuery)
export class GetBranchByIdHandler implements IQueryHandler<
  GetBranchByIdQuery,
  BranchReadModel
> {
  constructor(
    @Inject(BRANCH_READ_PORT)
    private readonly branchReadPort: BranchReadPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_READ_AUTHORIZATION_PORT)
    private readonly branchReadAuthorization: BranchReadAuthorizationPort,
  ) {}

  async execute(query: GetBranchByIdQuery): Promise<BranchReadModel> {
    const actorUserId = query.input.actorUserId.trim();
    const organizationId = query.input.organizationId.trim();
    const branchId = query.input.branchId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organizationStatus =
      await this.organizationLookup.findStatusById(organizationId);

    if (organizationStatus === null) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized = await this.branchReadAuthorization.canReadBranch({
      actorUserId,
      organizationId,
      branchId,
    });

    if (!isAuthorized) {
      throw new BranchReadForbiddenError();
    }

    const branch = await this.branchReadPort.findById(organizationId, branchId);

    if (!branch) {
      throw new BranchNotFoundError(organizationId, branchId);
    }

    return branch;
  }
}
