export const CART_ITEM_CODE = {
  QUANTITY_DECREASE_EXCEEDS_CURRENT:
    'CART_ITEM.QUANTITY_DECREASE_EXCEEDS_CURRENT',
} as const;

export type CartItemErrorCode =
  (typeof CART_ITEM_CODE)[keyof typeof CART_ITEM_CODE];
