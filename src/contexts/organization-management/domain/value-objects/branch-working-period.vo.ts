import {
  BRANCH_ERROR_CODE,
  InvalidBranchDataError,
} from '../errors/invalid-branch-data.error.js';

export const MINUTES_PER_DAY = 1440;

export interface BranchWorkingPeriodInput {
  readonly startMinute: number;
  readonly endMinute: number;
  readonly endsNextDay?: boolean;
}

export class BranchWorkingPeriod {
  private constructor(
    public readonly startMinute: number,
    public readonly endMinute: number,
    public readonly endsNextDay: boolean,
  ) {}

  static create(input: BranchWorkingPeriodInput): BranchWorkingPeriod {
    const startMinute = input.startMinute;
    const endMinute = input.endMinute;
    const endsNextDay = input.endsNextDay ?? false;

    if (
      !Number.isInteger(startMinute) ||
      !Number.isInteger(endMinute) ||
      typeof endsNextDay !== 'boolean'
    ) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'Working period minutes must be integers and endsNextDay must be a boolean.',
      );
    }

    if (startMinute < 0 || startMinute >= MINUTES_PER_DAY) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'Working period startMinute must be between 0 and 1439.',
      );
    }

    if (endsNextDay) {
      if (endMinute < 1 || endMinute >= startMinute) {
        throw new InvalidBranchDataError(
          BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
          'Overnight working period endMinute must be at least 1 and less than startMinute.',
        );
      }
    } else {
      if (endMinute <= startMinute || endMinute > MINUTES_PER_DAY) {
        throw new InvalidBranchDataError(
          BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
          'Same-day working period endMinute must be greater than startMinute and at most 1440.',
        );
      }
    }

    return new BranchWorkingPeriod(startMinute, endMinute, endsNextDay);
  }

  equals(other: BranchWorkingPeriod): boolean {
    return (
      this.startMinute === other.startMinute &&
      this.endMinute === other.endMinute &&
      this.endsNextDay === other.endsNextDay
    );
  }
}
