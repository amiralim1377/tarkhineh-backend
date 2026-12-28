import type { Branch } from '../../domain/entities/branch.js';

export const BRANCH_REPOSITORY_PORT = Symbol('BRANCH_REPOSITORY_PORT');

export interface BranchRepository {
  existsBySlug(organizationId: string, slug: string): Promise<boolean>;

  save(branch: Branch): Promise<void>;

  findById(organizationId: string, branchId: string): Promise<Branch | null>;

  update(branch: Branch): Promise<void>;
}
