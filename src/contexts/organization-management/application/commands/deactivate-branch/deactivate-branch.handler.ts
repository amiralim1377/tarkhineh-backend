import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ORGANIZATION_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { BranchNotFoundError } from '../../errors/branch-not-found.error.js';
import { BranchStatusUpdateForbiddenError } from '../../errors/branch-status-update-forbidden.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  BRANCH_STATUS_AUTHORIZATION_PORT,
  type BranchStatusAuthorizationPort,
} from '../../ports/branch-status-authorization.port.js';
import {
  BRANCH_REPOSITORY_PORT,
  type BranchRepository,
} from '../../ports/branch-repository.port.js';
import {
  ORGANIZATION_LOOKUP_PORT,
  type OrganizationLookupPort,
} from '../../ports/organization-lookup.port.js';
import {
  DeactivateBranchCommand,
  type DeactivateBranchResult,
} from './deactivate-branch.command.js';

@CommandHandler(DeactivateBranchCommand)
export class DeactivateBranchHandler implements ICommandHandler<
  DeactivateBranchCommand,
  DeactivateBranchResult
> {
  constructor(
    @Inject(BRANCH_REPOSITORY_PORT)
    private readonly branchRepository: BranchRepository,
    @Inject(ORGANIZATION_LOOKUP_PORT)
    private readonly organizationLookup: OrganizationLookupPort,
    @Inject(BRANCH_STATUS_AUTHORIZATION_PORT)
    private readonly branchStatusAuthorization: BranchStatusAuthorizationPort,
  ) {}

  async execute(
    command: DeactivateBranchCommand,
  ): Promise<DeactivateBranchResult> {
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

    const isAuthorized =
      await this.branchStatusAuthorization.canManageBranchStatus({
        actorUserId,
        organizationId,
        branchId,
      });

    if (!isAuthorized) {
      throw new BranchStatusUpdateForbiddenError();
    }

    const branch = await this.branchRepository.findById(
      organizationId,
      branchId,
    );

    if (!branch) {
      throw new BranchNotFoundError(organizationId, branchId);
    }

    if (branch.deactivate()) {
      await this.branchRepository.update(branch);
    }

    return {
      branchId: branch.id,
    };
  }
}
