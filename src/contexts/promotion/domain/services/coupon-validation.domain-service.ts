import type { Coupon } from '../entities/coupon.entity.js';
import { COUPON_STATUS } from '../types/coupon-status.type.js';
import {
  ELIGIBILITY_REJECTION_REASON,
  type EligibilityRejectionReason,
} from '../types/eligibility-rejection-reason.type.js';
import { SCHEDULE_STATUS } from '../types/schedule-status.type.js';

export interface ValidateCouponInput {
  readonly coupon: Coupon;
  readonly organizationId: string;
  readonly branchId: string;
  readonly customerId: string | null;
  readonly activeTotalUsageCount?: number;
  readonly customerUsageCount: number;
  readonly now: Date;
}

export type CouponValidationResult =
  | { readonly isValid: true }
  | { readonly isValid: false; readonly reason: EligibilityRejectionReason };

export class CouponValidationDomainService {
  validate(input: ValidateCouponInput): CouponValidationResult {
    const {
      coupon,
      organizationId,
      branchId,
      customerId,
      activeTotalUsageCount,
      customerUsageCount,
      now,
    } = input;

    if (coupon.organizationId !== organizationId) {
      return {
        isValid: false,
        reason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      };
    }

    if (coupon.status === COUPON_STATUS.ARCHIVED) {
      return {
        isValid: false,
        reason: ELIGIBILITY_REJECTION_REASON.COUPON_ARCHIVED,
      };
    }

    if (coupon.status === COUPON_STATUS.PAUSED) {
      return {
        isValid: false,
        reason: ELIGIBILITY_REJECTION_REASON.COUPON_PAUSED,
      };
    }

    if (!coupon.appliesToBranch(branchId)) {
      return {
        isValid: false,
        reason: ELIGIBILITY_REJECTION_REASON.COUPON_BRANCH_MISMATCH,
      };
    }

    if (coupon.schedule !== null) {
      const scheduleStatus = coupon.schedule.deriveStatusAt(now);
      if (scheduleStatus === SCHEDULE_STATUS.NOT_STARTED) {
        return {
          isValid: false,
          reason: ELIGIBILITY_REJECTION_REASON.COUPON_NOT_YET_STARTED,
        };
      }
      if (scheduleStatus === SCHEDULE_STATUS.EXPIRED) {
        return {
          isValid: false,
          reason: ELIGIBILITY_REJECTION_REASON.COUPON_EXPIRED,
        };
      }
    }

    if (!coupon.hasAvailableTotalCapacity(activeTotalUsageCount)) {
      return {
        isValid: false,
        reason: ELIGIBILITY_REJECTION_REASON.COUPON_USAGE_LIMIT_REACHED,
      };
    }

    if (coupon.maxUsesPerCustomer !== null) {
      if (!customerId) {
        return {
          isValid: false,
          reason: ELIGIBILITY_REJECTION_REASON.CUSTOMER_AUTHENTICATION_REQUIRED,
        };
      }

      if (customerUsageCount >= coupon.maxUsesPerCustomer) {
        return {
          isValid: false,
          reason: ELIGIBILITY_REJECTION_REASON.COUPON_CUSTOMER_LIMIT_REACHED,
        };
      }
    }

    return { isValid: true };
  }
}
