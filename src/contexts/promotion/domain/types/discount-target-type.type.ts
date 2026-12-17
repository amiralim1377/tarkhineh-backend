export const DISCOUNT_TARGET_TYPE = {
  PRODUCT: 'PRODUCT',
  CATEGORY: 'CATEGORY',
  ORDER: 'ORDER',
} as const;

export type DiscountTargetType =
  (typeof DISCOUNT_TARGET_TYPE)[keyof typeof DISCOUNT_TARGET_TYPE];
