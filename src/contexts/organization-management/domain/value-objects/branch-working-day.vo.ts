import {
  BRANCH_ERROR_CODE,
  InvalidBranchDataError,
} from '../errors/invalid-branch-data.error.js';
import { isWeekDay, type WeekDay } from '../types/week-day.js';
import {
  BranchWorkingPeriod,
  type BranchWorkingPeriodInput,
} from './branch-working-period.vo.js';

export interface BranchWorkingDayInput {
  readonly dayOfWeek: WeekDay;
  readonly isClosed: boolean;
  readonly periods: readonly BranchWorkingPeriodInput[];
}

export class BranchWorkingDay {
  private constructor(
    public readonly dayOfWeek: WeekDay,
    public readonly isClosed: boolean,
    public readonly periods: readonly BranchWorkingPeriod[],
  ) {}

  static create(input: BranchWorkingDayInput): BranchWorkingDay {
    if (!isWeekDay(input.dayOfWeek)) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'Working day of week is invalid.',
      );
    }

    if (typeof input.isClosed !== 'boolean') {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'Working day isClosed flag must be a boolean.',
      );
    }

    if (!Array.isArray(input.periods)) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'Working day periods must be an array.',
      );
    }

    const periods = input.periods
      .map((period) => BranchWorkingPeriod.create(period))
      .sort((a, b) => a.startMinute - b.startMinute);

    if (input.isClosed && periods.length > 0) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'A closed working day cannot have working periods.',
      );
    }

    if (!input.isClosed && periods.length === 0) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'An open working day must have at least one working period.',
      );
    }

    for (let index = 0; index < periods.length - 1; index += 1) {
      const current = periods[index]!;
      const next = periods[index + 1]!;

      if (current.endsNextDay) {
        throw new InvalidBranchDataError(
          BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
          'An overnight working period must be the last period of the day.',
        );
      }

      if (current.endMinute > next.startMinute) {
        throw new InvalidBranchDataError(
          BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
          'Working periods within the same day must not overlap.',
        );
      }
    }

    return new BranchWorkingDay(
      input.dayOfWeek,
      input.isClosed,
      Object.freeze(periods),
    );
  }
}
