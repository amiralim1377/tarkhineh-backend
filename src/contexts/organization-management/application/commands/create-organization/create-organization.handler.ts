import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  IDENTITY_ACCESS_USER_LOOKUP,
  type IdentityAccessUserLookup,
} from '../../../../identity-access/contracts/user-lookup.contract.js';
import { MEMBERSHIP_STATUS } from '../../../contracts/lifecycle-status.contract.js';
import { Organization } from '../../../domain/entities/organization.js';
import { OrganizationMembership } from '../../../domain/entities/organization-membership.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationSlugAlreadyExistsError } from '../../errors/organization-slug-already-exists.error.js';
import {
  ORGANIZATION_OWNERSHIP_UNIT_OF_WORK,
  type OrganizationOwnershipUnitOfWork,
} from '../../ports/organization-ownership-unit-of-work.port.js';
import {
  CreateOrganizationCommand,
  type CreateOrganizationResult,
} from './create-organization.command.js';

@CommandHandler(CreateOrganizationCommand)
export class CreateOrganizationHandler implements ICommandHandler<
  CreateOrganizationCommand,
  CreateOrganizationResult
> {
  constructor(
    @Inject(ORGANIZATION_OWNERSHIP_UNIT_OF_WORK)
    private readonly unitOfWork: OrganizationOwnershipUnitOfWork,
    @Inject(IDENTITY_ACCESS_USER_LOOKUP)
    private readonly userLookup: IdentityAccessUserLookup,
  ) {}

  async execute(
    command: CreateOrganizationCommand,
  ): Promise<CreateOrganizationResult> {
    const actorUserId = command.actorUserId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    const userStatus = await this.userLookup.findStatusById(actorUserId);

    if (userStatus === null) {
      throw new OrganizationMemberUserNotFoundError();
    }

    if (userStatus !== 'ACTIVE') {
      throw new OrganizationMemberUserNotActiveError();
    }

    // Construct domain entities before entering the transaction so IDs remain
    // stable across serializable transaction retries.
    const organization = Organization.create({
      name: command.input.name,
      slug: command.input.slug,
      ownerUserId: actorUserId,
    });

    const ownerMembership = OrganizationMembership.create({
      organizationId: organization.id,
      userId: actorUserId,
      status: MEMBERSHIP_STATUS.ACTIVE,
    });

    await this.unitOfWork.execute(async (context) => {
      const slugExists = await context.organizationRepository.existsBySlug(
        organization.slug,
      );

      if (slugExists) {
        throw new OrganizationSlugAlreadyExistsError(organization.slug);
      }

      await context.organizationRepository.save(organization);

      await context.organizationMembershipRepository.save(ownerMembership);

      await context.assignOrganizationOwnerRole({
        organizationId: organization.id,
        organizationMembershipId: ownerMembership.id,
        assignedByUserId: actorUserId,
      });
    });

    return {
      organizationId: organization.id,
    };
  }
}
