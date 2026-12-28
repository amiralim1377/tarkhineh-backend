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
  BRANCH_WORKING_HOURS_PORT,
  type BranchWorkingHoursPort,
} from '../../ports/branch-working-hours.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import type { BranchWorkingHoursReadModel } from '../../read-models/branch-working-hours.read-model.js';
import { GetBranchWorkingHoursQuery } from './get-branch-working-hours.query.js';

@QueryHandler(GetBranchWorkingHoursQuery)
export class GetBranchWorkingHoursHandler implements IQueryHandler<
  GetBranchWorkingHoursQuery,
  BranchWorkingHoursReadModel
> {
  constructor(
    @Inject(BRANCH_WORKING_HOURS_PORT)
    private readonly branchWorkingHoursPort: BranchWorkingHoursPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_READ_AUTHORIZATION_PORT)
    private readonly branchReadAuthorization: BranchReadAuthorizationPort,
  ) {}

  async execute(
    query: GetBranchWorkingHoursQuery,
  ): Promise<BranchWorkingHoursReadModel> {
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

    const workingHours = await this.branchWorkingHoursPort.findByBranchId(
      organizationId,
      branchId,
    );

    if (!workingHours) {
      throw new BranchNotFoundError(organizationId, branchId);
    }

    return workingHours;
  }
}
