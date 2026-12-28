import type { MembershipStatus } from '../../domain/types/lifecycle-status.js';
import type { OrganizationMembershipReadModel } from '../read-models/organization-membership.read-model.js';

export const ORGANIZATION_MEMBERSHIP_READ_PORT = Symbol(
  'ORGANIZATION_MEMBERSHIP_READ_PORT',
);

export interface FindOrganizationMembersPageInput {
  readonly organizationId: string;
  readonly status?: MembershipStatus;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface OrganizationMembershipReadPage {
  readonly items: readonly OrganizationMembershipReadModel[];
  readonly totalItems: number;
}

export interface OrganizationMembershipReadPort {
  findById(
    organizationId: string,
    membershipId: string,
  ): Promise<OrganizationMembershipReadModel | null>;

  findPage(
    input: FindOrganizationMembersPageInput,
  ): Promise<OrganizationMembershipReadPage>;
}
