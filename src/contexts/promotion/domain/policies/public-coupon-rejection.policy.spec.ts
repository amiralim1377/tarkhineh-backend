import { describe, expect, it } from 'vitest';
import { ELIGIBILITY_REJECTION_REASON } from '../types/eligibility-rejection-reason.type.js';
import {
  PUBLIC_COUPON_REJECTION_REASON,
  sanitizePublicCouponRejectionReason,
} from './public-coupon-rejection.policy.js';

describe('sanitizePublicCouponRejectionReason', () => {
  it('collapses existence, paused, archived, unstarted, and wrong-branch reasons into generic COUPON_NOT_APPLICABLE', () => {
    const sensitiveReasons = [
      ELIGIBILITY_REJECTION_REASON.COUPON_NOT_FOUND,
      ELIGIBILITY_REJECTION_REASON.COUPON_PAUSED,
      ELIGIBILITY_REJECTION_REASON.COUPON_ARCHIVED,
      ELIGIBILITY_REJECTION_REASON.COUPON_NOT_YET_STARTED,
      ELIGIBILITY_REJECTION_REASON.COUPON_BRANCH_MISMATCH,
      ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_ENABLED,
      ELIGIBILITY_REJECTION_REASON.PROMOTION_NOT_YET_STARTED,
      ELIGIBILITY_REJECTION_REASON.PROMOTION_BRANCH_MISMATCH,
      ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_ENABLED,
      ELIGIBILITY_REJECTION_REASON.CAMPAIGN_NOT_YET_STARTED,
      ELIGIBILITY_REJECTION_REASON.CAMPAIGN_BRANCH_MISMATCH,
      ELIGIBILITY_REJECTION_REASON.EXCLUDED_BY_EXCLUSIVE_PROMOTION,
      ELIGIBILITY_REJECTION_REASON.EXCLUSIVE_PROMOTION_CANNOT_STACK,
      ELIGIBILITY_REJECTION_REASON.CONFLICT_IN_EXCLUSIVITY_GROUP,
    ];

    for (const reason of sensitiveReasons) {
      expect(sanitizePublicCouponRejectionReason(reason)).toBe(
        PUBLIC_COUPON_REJECTION_REASON.COUPON_NOT_APPLICABLE,
      );
    }
  });

  it('preserves safe customer-actionable reasons and null inputs', () => {
    expect(sanitizePublicCouponRejectionReason(null)).toBeNull();
    expect(
      sanitizePublicCouponRejectionReason(
        ELIGIBILITY_REJECTION_REASON.COUPON_EXPIRED,
      ),
    ).toBe(PUBLIC_COUPON_REJECTION_REASON.COUPON_EXPIRED);
    expect(
      sanitizePublicCouponRejectionReason(
        ELIGIBILITY_REJECTION_REASON.MINIMUM_SUBTOTAL_NOT_MET,
      ),
    ).toBe(PUBLIC_COUPON_REJECTION_REASON.MINIMUM_SUBTOTAL_NOT_MET);
    expect(
      sanitizePublicCouponRejectionReason(
        ELIGIBILITY_REJECTION_REASON.PROMOTION_USAGE_LIMIT_REACHED,
      ),
    ).toBe(PUBLIC_COUPON_REJECTION_REASON.PROMOTION_USAGE_LIMIT_REACHED);
  });
});
