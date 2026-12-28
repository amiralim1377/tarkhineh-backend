import type { WeekDay } from '../../domain/types/week-day.js';

export interface BranchWorkingPeriodReadModel {
  readonly id: string;
  readonly startMinute: number;
  readonly endMinute: number;
  readonly endsNextDay: boolean;
}

export interface BranchWorkingDayReadModel {
  readonly id: string;
  readonly dayOfWeek: WeekDay;
  readonly isClosed: boolean;
  readonly periods: readonly BranchWorkingPeriodReadModel[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface BranchWorkingHoursReadModel {
  readonly organizationId: string;
  readonly branchId: string;
  readonly days: readonly BranchWorkingDayReadModel[];
}
