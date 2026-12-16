import {
  BRANCH_ERROR_CODE,
  InvalidBranchDataError,
} from '../errors/invalid-branch-data.error.js';
import { WEEK_DAYS_ORDER, type WeekDay } from '../types/week-day.js';
import {
  BranchWorkingDay,
  type BranchWorkingDayInput,
} from './branch-working-day.vo.js';

export class BranchWorkingSchedule {
  private constructor(public readonly days: readonly BranchWorkingDay[]) {}

  static create(inputs: readonly BranchWorkingDayInput[]): BranchWorkingSchedule {
    if (!Array.isArray(inputs)) {
      throw new InvalidBranchDataError(
        BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        'Working schedule days must be an array.',
      );
    }

    const daysByWeekDay = new Map<WeekDay, BranchWorkingDay>();

    for (const input of inputs) {
      const day = BranchWorkingDay.create(input);

      if (daysByWeekDay.has(day.dayOfWeek)) {
        throw new InvalidBranchDataError(
          BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
          `Duplicate working day entry for ${day.dayOfWeek}.`,
        );
      }

      daysByWeekDay.set(day.dayOfWeek, day);
    }

    for (let index = 0; index < WEEK_DAYS_ORDER.length; index += 1) {
      const currentDayName = WEEK_DAYS_ORDER[index]!;
      const nextDayName =
        WEEK_DAYS_ORDER[(index + 1) % WEEK_DAYS_ORDER.length]!;

      const currentDay = daysByWeekDay.get(currentDayName);
      const nextDay = daysByWeekDay.get(nextDayName);

      if (
        !currentDay ||
        currentDay.isClosed ||
        !nextDay ||
        nextDay.isClosed
      ) {
        continue;
      }

      const lastPeriod = currentDay.periods[currentDay.periods.length - 1];
      const firstNextPeriod = nextDay.periods[0];

      if (
        lastPeriod &&
        lastPeriod.endsNextDay &&
        firstNextPeriod &&
        firstNextPeriod.startMinute < lastPeriod.endMinute
      ) {
        throw new InvalidBranchDataError(
          BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
          `Overnight period on ${currentDayName} overlaps with ${nextDayName} opening hours.`,
        );
      }
    }

    const orderedDays = WEEK_DAYS_ORDER.flatMap((weekDay) => {
      const day = daysByWeekDay.get(weekDay);
      return day ? [day] : [];
    });

    return new BranchWorkingSchedule(Object.freeze(orderedDays));
  }
}
