export const PRICE_QUOTE_STATUS = {
  CALCULATED: 'CALCULATED',
  ISSUED: 'ISSUED',
} as const;

export type PriceQuoteStatus =
  (typeof PRICE_QUOTE_STATUS)[keyof typeof PRICE_QUOTE_STATUS];
