export const ORDER_CURRENCY = {
  TOMAN: 'TOMAN',
} as const;

export type OrderCurrency =
  (typeof ORDER_CURRENCY)[keyof typeof ORDER_CURRENCY];

export const ORDER_PRICE_SOURCE = {
  BASE_PRICE: 'BASE_PRICE',
  BRANCH_OVERRIDE: 'BRANCH_OVERRIDE',
} as const;

export type OrderPriceSource =
  (typeof ORDER_PRICE_SOURCE)[keyof typeof ORDER_PRICE_SOURCE];

export const ORDER_CHARGE_TYPE = {
  PACKAGING: 'PACKAGING',
  DELIVERY: 'DELIVERY',
  SERVICE: 'SERVICE',
  OTHER: 'OTHER',
} as const;

export type OrderChargeType =
  (typeof ORDER_CHARGE_TYPE)[keyof typeof ORDER_CHARGE_TYPE];

export const ORDER_TAX_CALCULATION_BASIS = {
  ITEMS_SUBTOTAL: 'ITEMS_SUBTOTAL',
  SUBTOTAL_AND_TAXABLE_CHARGES: 'SUBTOTAL_AND_TAXABLE_CHARGES',
} as const;

export type OrderTaxCalculationBasis =
  (typeof ORDER_TAX_CALCULATION_BASIS)[keyof typeof ORDER_TAX_CALCULATION_BASIS];

export const ORDER_ROUNDING_MODE = {
  HALF_UP: 'HALF_UP',
  HALF_EVEN: 'HALF_EVEN',
  FLOOR: 'FLOOR',
  CEIL: 'CEIL',
} as const;

export type OrderRoundingMode =
  (typeof ORDER_ROUNDING_MODE)[keyof typeof ORDER_ROUNDING_MODE];
