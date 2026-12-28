import type { BranchWorkingSchedule } from '../../domain/value-objects/branch-working-schedule.vo.js';
import type { BranchWorkingHoursReadModel } from '../read-models/branch-working-hours.read-model.js';

export const BRANCH_WORKING_HOURS_PORT = Symbol('BRANCH_WORKING_HOURS_PORT');

export interface BranchWorkingHoursPort {
  findByBranchId(
    organizationId: string,
    branchId: string,
  ): Promise<BranchWorkingHoursReadModel | null>;

  replaceSchedule(
    organizationId: string,
    branchId: string,
    schedule: BranchWorkingSchedule,
  ): Promise<void>;
}
