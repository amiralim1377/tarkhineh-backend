import type { OrganizationStatus } from '../../domain/types/lifecycle-status.js';
import type { OrganizationReadModel } from '../read-models/organization.read-model.js';

export const ORGANIZATION_READ_PORT = Symbol('ORGANIZATION_READ_PORT');

export interface FindUserOrganizationsPageInput {
  readonly userId: string;
  readonly status?: OrganizationStatus;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface OrganizationReadPage {
  readonly items: readonly OrganizationReadModel[];
  readonly totalItems: number;
}

export interface OrganizationReadPort {
  findById(organizationId: string): Promise<OrganizationReadModel | null>;

  findPageForUser(
    input: FindUserOrganizationsPageInput,
  ): Promise<OrganizationReadPage>;
}
