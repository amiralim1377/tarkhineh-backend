import type { OrganizationRepository } from './organization-repository.port.js';
import type { OrganizationMembershipPort } from './organization-membership.port.js';

export const ORGANIZATION_OWNERSHIP_UNIT_OF_WORK = Symbol(
  'ORGANIZATION_OWNERSHIP_UNIT_OF_WORK',
);

export interface OrganizationOwnershipUnitOfWorkContext {
  readonly organizationRepository: OrganizationRepository;
  readonly organizationMembershipRepository: OrganizationMembershipPort;

  assignOrganizationOwnerRole(input: {
    readonly organizationId: string;
    readonly organizationMembershipId: string;
    readonly assignedByUserId: string;
  }): Promise<void>;

  transferOrganizationOwnerRole(input: {
    readonly organizationId: string;
    readonly previousOwnerMembershipId: string;
    readonly newOwnerMembershipId: string;
    readonly assignedByUserId: string;
  }): Promise<void>;
}

export interface OrganizationOwnershipUnitOfWork {
  execute<T>(
    operation: (context: OrganizationOwnershipUnitOfWorkContext) => Promise<T>,
  ): Promise<T>;
}
