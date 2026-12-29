import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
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
  UpdateOrganizationCommand,
  type UpdateOrganizationResult,
} from './update-organization.command.js';

@CommandHandler(UpdateOrganizationCommand)
export class UpdateOrganizationHandler implements ICommandHandler<
  UpdateOrganizationCommand,
  UpdateOrganizationResult
> {
  constructor(
    @Inject(ORGANIZATION_REPOSITORY_PORT)
    private readonly organizationRepository: OrganizationRepository,
    @Inject(ORGANIZATION_UPDATE_AUTHORIZATION_PORT)
    private readonly organizationUpdateAuthorization: OrganizationUpdateAuthorizationPort,
  ) {}

  async execute(
    command: UpdateOrganizationCommand,
  ): Promise<UpdateOrganizationResult> {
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

    if (!organization.isActive()) {
      throw new OrganizationSuspendedError(organizationId);
    }

    const isAuthorized =
      await this.organizationUpdateAuthorization.canUpdateOrganization({
        actorUserId,
        organizationId,
      });

    if (!isAuthorized) {
      throw new OrganizationUpdateForbiddenError();
    }

    organization.rename(command.input.name);

    await this.organizationRepository.update(organization);

    return {
      organizationId: organization.id,
    };
  }
}
