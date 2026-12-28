import type { BranchStatus } from '../../domain/types/lifecycle-status.js';
import type { BranchReadModel } from '../read-models/branch.read-model.js';

export const BRANCH_READ_PORT = Symbol('BRANCH_READ_PORT');

export interface FindBranchesPageInput {
  readonly organizationId: string;
  readonly status?: BranchStatus;
  readonly search?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface BranchReadPage {
  readonly items: readonly BranchReadModel[];
  readonly totalItems: number;
}

export interface BranchReadPort {
  findById(
    organizationId: string,
    branchId: string,
  ): Promise<BranchReadModel | null>;

  findPage(input: FindBranchesPageInput): Promise<BranchReadPage>;
}
