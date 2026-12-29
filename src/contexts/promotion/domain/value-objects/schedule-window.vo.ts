import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  SCHEDULE_STATUS,
  type ScheduleStatus,
} from '../types/schedule-status.type.js';

/**
 * Half-open UTC validity interval [startsAt, endsAt):
 * startsAt is inclusive; endsAt is exclusive.
 */
export class ScheduleWindow {
  private constructor(
    private readonly _startsAt: Date,
    private readonly _endsAt: Date,
  ) {}

  static create(startsAt: Date, endsAt: Date): ScheduleWindow {
    if (
      !(startsAt instanceof Date) ||
      Number.isNaN(startsAt.getTime()) ||
      !(endsAt instanceof Date) ||
      Number.isNaN(endsAt.getTime())
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.SCHEDULE_INVALID,
        'Schedule startsAt and endsAt must be valid Date instances.',
      );
    }

    if (startsAt.getTime() >= endsAt.getTime()) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.SCHEDULE_INVALID,
        'Schedule startsAt must be strictly earlier than endsAt.',
      );
    }

    return new ScheduleWindow(new Date(startsAt), new Date(endsAt));
  }

  get startsAt(): Date {
    return new Date(this._startsAt);
  }

  get endsAt(): Date {
    return new Date(this._endsAt);
  }

  deriveStatusAt(now: Date): ScheduleStatus {
    if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.SCHEDULE_INVALID,
        'Schedule evaluation time must be a valid Date instance.',
      );
    }

    const nowMs = now.getTime();

    if (nowMs < this._startsAt.getTime()) {
      return SCHEDULE_STATUS.NOT_STARTED;
    }

    if (nowMs >= this._endsAt.getTime()) {
      return SCHEDULE_STATUS.EXPIRED;
    }

    return SCHEDULE_STATUS.ACTIVE;
  }

  isActiveAt(now: Date): boolean {
    return this.deriveStatusAt(now) === SCHEDULE_STATUS.ACTIVE;
  }

  isContainedWithin(parent: ScheduleWindow): boolean {
    return (
      this._startsAt.getTime() >= parent._startsAt.getTime() &&
      this._endsAt.getTime() <= parent._endsAt.getTime()
    );
  }

  equals(other: ScheduleWindow): boolean {
    return (
      other instanceof ScheduleWindow &&
      this._startsAt.getTime() === other._startsAt.getTime() &&
      this._endsAt.getTime() === other._endsAt.getTime()
    );
  }
}
