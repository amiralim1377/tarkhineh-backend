import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationUpdateForbiddenError } from '../../errors/organization-update-forbidden.error.js';
import {
  ORGANIZATION_UPDATE_AUTHORIZATION_PORT,
  type OrganizationUpdateAuthorizationPort,
} from '../../ports/organization-update-authorization.port.js';
import {
  ORGANIZATION_REPOSITORY_PORT,
  type OrganizationRepository,
} from '../../ports/organization-repository.port.js';
import {
  SuspendOrganizationCommand,
  type SuspendOrganizationResult,
} from './suspend-organization.command.js';

@CommandHandler(SuspendOrganizationCommand)
export class SuspendOrganizationHandler implements ICommandHandler<
  SuspendOrganizationCommand,
  SuspendOrganizationResult
> {
  constructor(
    @Inject(ORGANIZATION_REPOSITORY_PORT)
    private readonly organizationRepository: OrganizationRepository,
    @Inject(ORGANIZATION_UPDATE_AUTHORIZATION_PORT)
    private readonly organizationUpdateAuthorization: OrganizationUpdateAuthorizationPort,
  ) {}

  async execute(
    command: SuspendOrganizationCommand,
  ): Promise<SuspendOrganizationResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const organization =
      await this.organizationRepository.findById(organizationId);

    if (!organization) {
      throw new OrganizationNotFoundError(organizationId);
    }

    const isAuthorized =
      await this.organizationUpdateAuthorization.canUpdateOrganization({
        actorUserId,
        organizationId,
      });

    if (!isAuthorized) {
      throw new OrganizationUpdateForbiddenError();
    }

    if (organization.suspend()) {
      await this.organizationRepository.update(organization);
    }

    return {
      organizationId: organization.id,
    };
  }
}
