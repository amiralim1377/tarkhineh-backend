export const PRICING_CURRENCY = {
  TOMAN: 'TOMAN',
} as const;

export type PricingCurrency =
  (typeof PRICING_CURRENCY)[keyof typeof PRICING_CURRENCY];
