import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  IDENTITY_ACCESS_USER_LOOKUP,
  type IdentityAccessUserLookup,
} from '../../../../identity-access/contracts/user-lookup.contract.js';
import {
  InvalidOrganizationDataError,
  ORGANIZATION_MANAGEMENT_ERROR_CODE,
} from '../../../domain/errors/invalid-organization-data.error.js';
import { OrganizationActorRequiredError } from '../../errors/organization-actor-required.error.js';
import { OrganizationMemberUserNotActiveError } from '../../errors/organization-member-user-not-active.error.js';
import { OrganizationMemberUserNotFoundError } from '../../errors/organization-member-user-not-found.error.js';
import { OrganizationMembershipNotActiveError } from '../../errors/organization-membership-not-active.error.js';
import { OrganizationMembershipNotFoundError } from '../../errors/organization-membership-not-found.error.js';
import { OrganizationNotFoundError } from '../../errors/organization-not-found.error.js';
import { OrganizationOwnershipTransferForbiddenError } from '../../errors/organization-ownership-transfer-forbidden.error.js';
import { OrganizationSuspendedError } from '../../errors/organization-suspended.error.js';
import {
  ORGANIZATION_OWNERSHIP_UNIT_OF_WORK,
  type OrganizationOwnershipUnitOfWork,
} from '../../ports/organization-ownership-unit-of-work.port.js';
import {
  TransferOrganizationOwnershipCommand,
  type TransferOrganizationOwnershipResult,
} from './transfer-organization-ownership.command.js';

@CommandHandler(TransferOrganizationOwnershipCommand)
export class TransferOrganizationOwnershipHandler
  implements
    ICommandHandler<
      TransferOrganizationOwnershipCommand,
      TransferOrganizationOwnershipResult
    >
{
  constructor(
    @Inject(ORGANIZATION_OWNERSHIP_UNIT_OF_WORK)
    private readonly unitOfWork: OrganizationOwnershipUnitOfWork,
    @Inject(IDENTITY_ACCESS_USER_LOOKUP)
    private readonly userLookup: IdentityAccessUserLookup,
  ) {}

  async execute(
    command: TransferOrganizationOwnershipCommand,
  ): Promise<TransferOrganizationOwnershipResult> {
    const actorUserId = command.actorUserId.trim();
    const organizationId = command.organizationId.trim();
    const newOwnerUserId = command.newOwnerUserId.trim();

    if (!actorUserId) {
      throw new OrganizationActorRequiredError();
    }

    if (!newOwnerUserId) {
      throw new InvalidOrganizationDataError(
        ORGANIZATION_MANAGEMENT_ERROR_CODE.ORGANIZATION.OWNER_REQUIRED,
        'New organization owner user ID is required.',
      );
    }

    return this.unitOfWork.execute(async (context) => {
      const organization =
        await context.organizationRepository.findById(organizationId);

      if (!organization) {
        throw new OrganizationNotFoundError(organizationId);
      }

      if (!organization.isOwnedBy(actorUserId)) {
        throw new OrganizationOwnershipTransferForbiddenError();
      }

      if (!organization.isActive()) {
        throw new OrganizationSuspendedError(organizationId);
      }

      if (organization.isOwnedBy(newOwnerUserId)) {
        return {
          organizationId: organization.id,
          ownerUserId: organization.ownerUserId,
        };
      }

      const newOwnerStatus =
        await this.userLookup.findStatusById(newOwnerUserId);

      if (newOwnerStatus === null) {
        throw new OrganizationMemberUserNotFoundError();
      }

      if (newOwnerStatus !== 'ACTIVE') {
        throw new OrganizationMemberUserNotActiveError();
      }

      const newOwnerMembership =
        await context.organizationMembershipRepository.findByOrganizationAndUser(
          organizationId,
          newOwnerUserId,
        );

      if (!newOwnerMembership) {
        throw new OrganizationMembershipNotFoundError(
          organizationId,
          newOwnerUserId,
        );
      }

      if (!newOwnerMembership.isActive()) {
        throw new OrganizationMembershipNotActiveError();
      }

      const previousOwnerMembership =
        await context.organizationMembershipRepository.findByOrganizationAndUser(
          organizationId,
          actorUserId,
        );

      if (!previousOwnerMembership || !previousOwnerMembership.isActive()) {
        throw new OrganizationMembershipNotActiveError();
      }

      organization.transferOwnership(newOwnerUserId);
      await context.organizationRepository.update(organization);

      await context.transferOwnerRole({
        organizationId,
        previousOwnerMembershipId: previousOwnerMembership.id,
        newOwnerMembershipId: newOwnerMembership.id,
        assignedByUserId: actorUserId,
      });

      return {
        organizationId: organization.id,
        ownerUserId: organization.ownerUserId,
      };
    });
  }
}
