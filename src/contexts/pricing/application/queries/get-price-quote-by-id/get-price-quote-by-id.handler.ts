import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import type { PriceQuoteContractView } from '../../../contracts/pricing-quote.contract.js';
import { PriceQuoteNotFoundError } from '../../errors/price-quote-not-found.error.js';
import { PricingForbiddenError } from '../../errors/pricing-forbidden.error.js';
import { PricingReadModelMapper } from '../../mappers/pricing-read-model.mapper.js';
import {
  PRICE_QUOTE_REPOSITORY_PORT,
  type PriceQuoteRepository,
} from '../../ports/price-quote.repository.port.js';
import {
  PRICING_POLICY_AUTHORIZATION_PORT,
  type PricingPolicyAuthorizationPort,
} from '../../ports/pricing-policy-authorization.port.js';
import { GetPriceQuoteByIdQuery } from './get-price-quote-by-id.query.js';

@QueryHandler(GetPriceQuoteByIdQuery)
export class GetPriceQuoteByIdHandler
  implements IQueryHandler<GetPriceQuoteByIdQuery, PriceQuoteContractView>
{
  constructor(
    @Inject(PRICE_QUOTE_REPOSITORY_PORT)
    private readonly quoteRepository: PriceQuoteRepository,
    @Inject(PRICING_POLICY_AUTHORIZATION_PORT)
    private readonly authorizationPort: PricingPolicyAuthorizationPort,
  ) {}

  async execute(
    query: GetPriceQuoteByIdQuery,
  ): Promise<PriceQuoteContractView> {
    const { quoteId, actorUserId } = query.input;
    const quote = await this.quoteRepository.findById(quoteId);

    if (!quote) {
      throw new PriceQuoteNotFoundError(quoteId);
    }

    const isOwner =
      quote.requestedByUserId !== null &&
      quote.requestedByUserId === actorUserId.trim();

    if (!isOwner) {
      if (quote.organizationId === null || quote.branchId === null) {
        throw new PricingForbiddenError(
          'Actor is not authorized to view this price quote.',
        );
      }

      const canReadBranch =
        await this.authorizationPort.canReadBranchPricingPolicy({
          actorUserId,
          organizationId: quote.organizationId,
          branchId: quote.branchId,
        });

      if (!canReadBranch) {
        throw new PricingForbiddenError(
          'Actor is not authorized to view this price quote.',
        );
      }
    }

    return PricingReadModelMapper.toQuoteContractView(quote);
  }
}
