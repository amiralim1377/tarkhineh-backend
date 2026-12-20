export const ORDER_FULFILLMENT_TYPE = {
  DELIVERY: 'DELIVERY',
  PICKUP: 'PICKUP',
  DINE_IN: 'DINE_IN',
} as const;

export type OrderFulfillmentType =
  (typeof ORDER_FULFILLMENT_TYPE)[keyof typeof ORDER_FULFILLMENT_TYPE];
