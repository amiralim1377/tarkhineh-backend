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
  ActivateOrganizationCommand,
  type ActivateOrganizationResult,
} from './activate-organization.command.js';

@CommandHandler(ActivateOrganizationCommand)
export class ActivateOrganizationHandler implements ICommandHandler<
  ActivateOrganizationCommand,
  ActivateOrganizationResult
> {
  constructor(
    @Inject(ORGANIZATION_REPOSITORY_PORT)
    private readonly organizationRepository: OrganizationRepository,
    @Inject(ORGANIZATION_UPDATE_AUTHORIZATION_PORT)
    private readonly organizationUpdateAuthorization: OrganizationUpdateAuthorizationPort,
  ) {}

  async execute(
    command: ActivateOrganizationCommand,
  ): Promise<ActivateOrganizationResult> {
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

    // Notice: when an organization is SUSPENDED, PermissionEvaluator returns
    // ORGANIZATION_INACTIVE (denied) for all permission checks!
    // Therefore, activating a suspended organization must allow the organization's
    // owner directly (verified via organization.isOwnedBy(actorUserId)), or via
    // authorization when already active (idempotent case).
    if (organization.isActive()) {
      const isAuthorized =
        await this.organizationUpdateAuthorization.canUpdateOrganization({
          actorUserId,
          organizationId,
        });

      if (!isAuthorized) {
        throw new OrganizationUpdateForbiddenError();
      }

      return {
        organizationId: organization.id,
      };
    }

    if (!organization.isOwnedBy(actorUserId)) {
      throw new OrganizationUpdateForbiddenError();
    }

    if (organization.activate()) {
      await this.organizationRepository.update(organization);
    }

    return {
      organizationId: organization.id,
    };
  }
}
