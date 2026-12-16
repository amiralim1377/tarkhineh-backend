export const PRICE_SOURCE = {
  BASE_PRICE: 'BASE_PRICE',
  BRANCH_OVERRIDE: 'BRANCH_OVERRIDE',
} as const;

export type PriceSource = (typeof PRICE_SOURCE)[keyof typeof PRICE_SOURCE];
