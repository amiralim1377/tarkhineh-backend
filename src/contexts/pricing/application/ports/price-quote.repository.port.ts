import type { PriceQuote } from '../../domain/entities/price-quote.entity.js';

export const PRICE_QUOTE_REPOSITORY_PORT = Symbol(
  'PRICE_QUOTE_REPOSITORY_PORT',
);

export interface PriceQuoteRepository {
  findById(quoteId: string): Promise<PriceQuote | null>;

  save(quote: PriceQuote): Promise<void>;
}
