export const COUPON_USAGE_STATUS = {
  RESERVED: 'RESERVED',
  REDEEMED: 'REDEEMED',
  RELEASED: 'RELEASED',
  EXPIRED: 'EXPIRED',
} as const;

export type CouponUsageStatus =
  (typeof COUPON_USAGE_STATUS)[keyof typeof COUPON_USAGE_STATUS];
