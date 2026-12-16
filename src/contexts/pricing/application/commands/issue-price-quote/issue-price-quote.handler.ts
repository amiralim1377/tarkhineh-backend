import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { PriceQuoteContractView } from '../../../contracts/pricing-quote.contract.js';
import { PricingQuoteApplicationService } from '../../services/pricing-quote.application-service.js';
import { IssuePriceQuoteCommand } from './issue-price-quote.command.js';

@CommandHandler(IssuePriceQuoteCommand)
export class IssuePriceQuoteHandler
  implements ICommandHandler<IssuePriceQuoteCommand, PriceQuoteContractView>
{
  constructor(
    private readonly pricingQuoteService: PricingQuoteApplicationService,
  ) {}

  async execute(
    command: IssuePriceQuoteCommand,
  ): Promise<PriceQuoteContractView> {
    return this.pricingQuoteService.issueQuote(command.input);
  }
}
