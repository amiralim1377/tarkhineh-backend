import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import type { PriceQuoteContractView } from '../../../contracts/pricing-quote.contract.js';
import { PricingQuoteApplicationService } from '../../services/pricing-quote.application-service.js';
import { PreviewPriceQuoteQuery } from './preview-price-quote.query.js';

@QueryHandler(PreviewPriceQuoteQuery)
export class PreviewPriceQuoteHandler
  implements IQueryHandler<PreviewPriceQuoteQuery, PriceQuoteContractView>
{
  constructor(
    private readonly pricingQuoteService: PricingQuoteApplicationService,
  ) {}

  async execute(
    query: PreviewPriceQuoteQuery,
  ): Promise<PriceQuoteContractView> {
    return this.pricingQuoteService.previewQuote(query.input);
  }
}
