import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type { PriceQuoteRepository } from '../../application/ports/price-quote.repository.port.js';
import type { PriceQuote } from '../../domain/entities/price-quote.entity.js';
import {
  PrismaPriceQuoteMapper,
  type PrismaPriceQuoteRecord,
} from './mappers/prisma-price-quote.mapper.js';

type PriceQuotePrismaClient = Pick<Prisma.TransactionClient, 'priceQuote'>;

const QUOTE_INCLUDE = {
  lines: {
    orderBy: [{ lineOrder: 'asc' }],
  },
  charges: {
    orderBy: [{ chargeOrder: 'asc' }],
  },
} satisfies Prisma.PriceQuoteInclude;

@Injectable()
export class PrismaPriceQuoteRepository implements PriceQuoteRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PriceQuotePrismaClient,
  ) {}

  async findById(quoteId: string): Promise<PriceQuote | null> {
    const normalizedId = quoteId.trim();
    if (!normalizedId) {
      return null;
    }

    let record: PrismaPriceQuoteRecord | null;

    try {
      record = await this.prisma.priceQuote.findUnique({
        where: { id: normalizedId },
        include: QUOTE_INCLUDE,
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }

    if (!record) {
      return null;
    }

    return PrismaPriceQuoteMapper.toDomain(record);
  }

  async save(quote: PriceQuote): Promise<void> {
    const data = PrismaPriceQuoteMapper.toPersistence(quote);

    try {
      await this.prisma.priceQuote.create({
        data: {
          id: data.id,
          organizationId: data.organizationId,
          branchId: data.branchId,
          isPolicyConfigured: data.isPolicyConfigured,
          purpose: data.purpose,
          fulfillmentType: data.fulfillmentType,
          requestedByUserId: data.requestedByUserId,
          cartId: data.cartId,
          status: data.status,
          currency: data.currency,
          itemsSubtotalInToman: data.itemsSubtotalInToman,
          chargesTotalInToman: data.chargesTotalInToman,
          taxRateBps: data.taxRateBps,
          taxCalculationBasis: data.taxCalculationBasis,
          roundingMode: data.roundingMode,
          taxableAmountInToman: data.taxableAmountInToman,
          taxAmountInToman: data.taxAmountInToman,
          finalTotalInToman: data.finalTotalInToman,
          orderableItemsCount: data.orderableItemsCount,
          unavailableItemsCount: data.unavailableItemsCount,
          totalQuantity: data.totalQuantity,
          createdAt: data.createdAt,
          lines: {
            create: data.lines,
          },
          charges: {
            create: data.charges,
          },
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
