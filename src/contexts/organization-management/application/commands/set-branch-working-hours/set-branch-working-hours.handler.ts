import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { BranchWorkingSchedule } from '../../../domain/value-objects/branch-working-schedule.vo.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchUpdateForbiddenError } from '../../errors/branch-update-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  BRANCH_UPDATE_AUTHORIZATION_PORT,
  type BranchUpdateAuthorizationPort,
} from '../../ports/branch-update-authorization.port.js';
import {
  BRANCH_WORKING_HOURS_PORT,
  type BranchWorkingHoursPort,
} from '../../ports/branch-working-hours.port.js';
import {
  BRANCH_REPOSITORY_PORT,
  type BranchRepository,
} from '../../ports/branch-repository.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  SetBranchWorkingHoursCommand,
  type SetBranchWorkingHoursResult,
} from './set-branch-working-hours.command.js';

@CommandHandler(SetBranchWorkingHoursCommand)
export class SetBranchWorkingHoursHandler implements ICommandHandler<
  SetBranchWorkingHoursCommand,
  SetBranchWorkingHoursResult
> {
  constructor(
    @Inject(BRANCH_REPOSITORY_PORT)
    private readonly branchRepository: BranchRepository,
    @Inject(BRANCH_WORKING_HOURS_PORT)
    private readonly branchWorkingHours: BranchWorkingHoursPort,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_UPDATE_AUTHORIZATION_PORT)
    private readonly branchUpdateAuthorization: BranchUpdateAuthorizationPort,
  ) {}

  async execute(
    command: SetBranchWorkingHoursCommand,
  ): Promise<SetBranchWorkingHoursResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();
    const branchId = command.branchId.trim();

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

    const isAuthorized = await this.branchUpdateAuthorization.canUpdateBranch({
      actorUserId,
      organizationId,
      branchId,
    });

    if (!isAuthorized) {
      throw new BranchUpdateForbiddenError();
    }

    const schedule = BranchWorkingSchedule.create(command.input.days);

    await this.branchWorkingHours.replaceSchedule(
      organizationId,
      branchId,
      schedule,
    );

    return {
      branchId: branch.id,
    };
  }
}
