export const COUPON_STATUS = {
  ENABLED: 'ENABLED',
  PAUSED: 'PAUSED',
  ARCHIVED: 'ARCHIVED',
} as const;

export type CouponStatus =
  (typeof COUPON_STATUS)[keyof typeof COUPON_STATUS];
