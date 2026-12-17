export const DISCOUNT_EFFECT_TYPE = {
  PERCENTAGE: 'PERCENTAGE',
  FIXED_AMOUNT: 'FIXED_AMOUNT',
} as const;

export type DiscountEffectType =
  (typeof DISCOUNT_EFFECT_TYPE)[keyof typeof DISCOUNT_EFFECT_TYPE];
