import { describe, expect, it } from 'vitest';
import {
  BRANCH_ERROR_CODE,
  InvalidBranchDataError,
} from '../errors/invalid-branch-data.error.js';
import { WEEK_DAY } from '../types/week-day.js';
import { BranchWorkingDay } from './branch-working-day.vo.js';
import { BranchWorkingPeriod } from './branch-working-period.vo.js';
import { BranchWorkingSchedule } from './branch-working-schedule.vo.js';

describe('BranchWorkingSchedule', () => {
  describe('BranchWorkingPeriod', () => {
    it('creates a valid same-day working period', () => {
      const period = BranchWorkingPeriod.create({
        startMinute: 540,
        endMinute: 1380,
      });

      expect(period.startMinute).toBe(540);
      expect(period.endMinute).toBe(1380);
      expect(period.endsNextDay).toBe(false);
    });

    it('creates a valid overnight working period', () => {
      const period = BranchWorkingPeriod.create({
        startMinute: 1140,
        endMinute: 120,
        endsNextDay: true,
      });

      expect(period.startMinute).toBe(1140);
      expect(period.endMinute).toBe(120);
      expect(period.endsNextDay).toBe(true);
    });

    it('rejects same-day period where endMinute <= startMinute', () => {
      expect(() =>
        BranchWorkingPeriod.create({
          startMinute: 600,
          endMinute: 600,
        }),
      ).toThrowError(InvalidBranchDataError);
    });

    it('rejects overnight period where endMinute >= startMinute', () => {
      expect(() =>
        BranchWorkingPeriod.create({
          startMinute: 600,
          endMinute: 600,
          endsNextDay: true,
        }),
      ).toThrowError(InvalidBranchDataError);
    });

    it('rejects out-of-range minutes', () => {
      expect(() =>
        BranchWorkingPeriod.create({
          startMinute: -1,
          endMinute: 600,
        }),
      ).toThrowError(InvalidBranchDataError);

      expect(() =>
        BranchWorkingPeriod.create({
          startMinute: 600,
          endMinute: 1441,
        }),
      ).toThrowError(InvalidBranchDataError);
    });
  });

  describe('BranchWorkingDay', () => {
    it('sorts non-overlapping periods ascending by startMinute', () => {
      const day = BranchWorkingDay.create({
        dayOfWeek: WEEK_DAY.SATURDAY,
        isClosed: false,
        periods: [
          { startMinute: 1080, endMinute: 1380 },
          { startMinute: 690, endMinute: 930 },
        ],
      });

      expect(day.periods.map((p) => p.startMinute)).toEqual([690, 1080]);
    });

    it('rejects closed day with periods', () => {
      expect(() =>
        BranchWorkingDay.create({
          dayOfWeek: WEEK_DAY.FRIDAY,
          isClosed: true,
          periods: [{ startMinute: 540, endMinute: 1000 }],
        }),
      ).toThrowError(
        expect.objectContaining({
          code: BRANCH_ERROR_CODE.WORKING_HOURS_INVALID,
        }),
      );
    });

    it('rejects open day without periods', () => {
      expect(() =>
        BranchWorkingDay.create({
          dayOfWeek: WEEK_DAY.FRIDAY,
          isClosed: false,
          periods: [],
        }),
      ).toThrowError(InvalidBranchDataError);
    });

    it('rejects overlapping periods on the same day', () => {
      expect(() =>
        BranchWorkingDay.create({
          dayOfWeek: WEEK_DAY.MONDAY,
          isClosed: false,
          periods: [
            { startMinute: 600, endMinute: 900 },
            { startMinute: 850, endMinute: 1100 },
          ],
        }),
      ).toThrowError(InvalidBranchDataError);
    });

    it('rejects an overnight period followed by another period on the same day', () => {
      expect(() =>
        BranchWorkingDay.create({
          dayOfWeek: WEEK_DAY.MONDAY,
          isClosed: false,
          periods: [
            { startMinute: 600, endMinute: 120, endsNextDay: true },
            { startMinute: 900, endMinute: 1100 },
          ],
        }),
      ).toThrowError(InvalidBranchDataError);
    });
  });

  describe('BranchWorkingSchedule', () => {
    it('orders days according to WEEK_DAYS_ORDER', () => {
      const schedule = BranchWorkingSchedule.create([
        {
          dayOfWeek: WEEK_DAY.MONDAY,
          isClosed: false,
          periods: [{ startMinute: 600, endMinute: 1200 }],
        },
        {
          dayOfWeek: WEEK_DAY.SATURDAY,
          isClosed: true,
          periods: [],
        },
      ]);

      expect(schedule.days.map((d) => d.dayOfWeek)).toEqual([
        WEEK_DAY.SATURDAY,
        WEEK_DAY.MONDAY,
      ]);
    });

    it('rejects duplicate days', () => {
      expect(() =>
        BranchWorkingSchedule.create([
          { dayOfWeek: WEEK_DAY.SATURDAY, isClosed: true, periods: [] },
          { dayOfWeek: WEEK_DAY.SATURDAY, isClosed: true, periods: [] },
        ]),
      ).toThrowError(InvalidBranchDataError);
    });

    it('rejects cross-midnight overlap between consecutive days including Friday to Saturday', () => {
      expect(() =>
        BranchWorkingSchedule.create([
          {
            dayOfWeek: WEEK_DAY.FRIDAY,
            isClosed: false,
            periods: [{ startMinute: 1140, endMinute: 180, endsNextDay: true }],
          },
          {
            dayOfWeek: WEEK_DAY.SATURDAY,
            isClosed: false,
            periods: [{ startMinute: 120, endMinute: 900 }],
          },
        ]),
      ).toThrowError(InvalidBranchDataError);
    });

    it('allows consecutive days when next day starts at or after overnight endMinute', () => {
      const schedule = BranchWorkingSchedule.create([
        {
          dayOfWeek: WEEK_DAY.FRIDAY,
          isClosed: false,
          periods: [{ startMinute: 1140, endMinute: 120, endsNextDay: true }],
        },
        {
          dayOfWeek: WEEK_DAY.SATURDAY,
          isClosed: false,
          periods: [{ startMinute: 120, endMinute: 900 }],
        },
      ]);

      expect(schedule.days).toHaveLength(2);
    });
  });
});
