export interface GetPriceQuoteByIdQueryInput {
  readonly quoteId: string;
  readonly actorUserId: string;
}

export class GetPriceQuoteByIdQuery {
  constructor(readonly input: GetPriceQuoteByIdQueryInput) {}
}
