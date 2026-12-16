export const QUOTE_PURPOSE = {
  CART_PREVIEW: 'CART_PREVIEW',
  ORDER_CHECKOUT: 'ORDER_CHECKOUT',
  MANUAL_QUOTE: 'MANUAL_QUOTE',
} as const;

export type QuotePurpose = (typeof QUOTE_PURPOSE)[keyof typeof QUOTE_PURPOSE];
