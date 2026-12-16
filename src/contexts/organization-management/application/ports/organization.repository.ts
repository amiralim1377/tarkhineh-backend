import type { Organization } from '../../domain/entities/organization.js';

export const ORGANIZATION_REPOSITORY = Symbol('ORGANIZATION_REPOSITORY');

export interface OrganizationRepository {
  existsBySlug(slug: string): Promise<boolean>;

  save(organization: Organization): Promise<void>;

  findById(organizationId: string): Promise<Organization | null>;

  update(organization: Organization): Promise<void>;
}
