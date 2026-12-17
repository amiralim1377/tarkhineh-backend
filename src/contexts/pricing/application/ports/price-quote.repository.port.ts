import type { PriceQuote } from '../../domain/entities/price-quote.entity.js';

export const PRICE_QUOTE_REPOSITORY_PORT = Symbol(
  'PRICE_QUOTE_REPOSITORY_PORT',
);

export class DuplicatePriceQuoteIdempotencyError extends Error {
  constructor(
    readonly requestedByUserId: string,
    readonly idempotencyKey: string,
  ) {
    super(
      `Duplicate PriceQuote idempotency key "${idempotencyKey}" for user "${requestedByUserId}".`,
    );
    this.name = DuplicatePriceQuoteIdempotencyError.name;
  }
}

export interface PriceQuoteRepository {
  findById(quoteId: string): Promise<PriceQuote | null>;

  findByIdempotencyKey(
    requestedByUserId: string,
    idempotencyKey: string,
  ): Promise<PriceQuote | null>;

  save(quote: PriceQuote): Promise<void>;
}
