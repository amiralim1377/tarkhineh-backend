export const CART_ITEM_CODE = {
  QUANTITY_WOULD_BECOME_NON_POSITIVE:
    'CART_ITEM.QUANTITY_WOULD_BECOME_NON_POSITIVE',
} as const;

export type CartItemErrorCode =
  (typeof CART_ITEM_CODE)[keyof typeof CART_ITEM_CODE];
