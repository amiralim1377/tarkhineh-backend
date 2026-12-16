export const WEEK_DAY = {
  SATURDAY: 'SATURDAY',
  SUNDAY: 'SUNDAY',
  MONDAY: 'MONDAY',
  TUESDAY: 'TUESDAY',
  WEDNESDAY: 'WEDNESDAY',
  THURSDAY: 'THURSDAY',
  FRIDAY: 'FRIDAY',
} as const;

export type WeekDay = (typeof WEEK_DAY)[keyof typeof WEEK_DAY];

export const WEEK_DAYS_ORDER: readonly WeekDay[] = Object.freeze([
  WEEK_DAY.SATURDAY,
  WEEK_DAY.SUNDAY,
  WEEK_DAY.MONDAY,
  WEEK_DAY.TUESDAY,
  WEEK_DAY.WEDNESDAY,
  WEEK_DAY.THURSDAY,
  WEEK_DAY.FRIDAY,
]);

export function isWeekDay(value: unknown): value is WeekDay {
  return (
    typeof value === 'string' &&
    WEEK_DAYS_ORDER.includes(value as WeekDay)
  );
}
