import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  DuplicatePriceQuoteIdempotencyError,
  type PriceQuoteRepository,
} from '../../application/ports/price-quote.repository.port.js';
import type { PriceQuote } from '../../domain/entities/price-quote.entity.js';
import {
  PrismaPriceQuoteMapper,
  type PrismaPriceQuoteRecord,
} from './mappers/prisma-price-quote.mapper.js';

const QUOTE_INCLUDE = {
  lines: {
    orderBy: [{ lineOrder: 'asc' }],
  },
  charges: {
    orderBy: [{ chargeOrder: 'asc' }],
  },
  appliedPromotions: {
    orderBy: [{ applicationOrder: 'asc' }],
    include: {
      lineAllocations: {
        orderBy: [{ allocationOrder: 'asc' }],
      },
    },
  },
} satisfies Prisma.PriceQuoteInclude;

@Injectable()
export class PrismaPriceQuoteRepository implements PriceQuoteRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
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

  async findByIdempotencyKey(
    requestedByUserId: string,
    idempotencyKey: string,
  ): Promise<PriceQuote | null> {
    const normalizedUser = requestedByUserId.trim();
    const normalizedKey = idempotencyKey.trim();
    if (!normalizedUser || !normalizedKey) {
      return null;
    }

    try {
      const record = await this.prisma.priceQuote.findFirst({
        where: {
          requestedByUserId: normalizedUser,
          idempotencyKey: normalizedKey,
        },
        include: QUOTE_INCLUDE,
      });

      return record ? PrismaPriceQuoteMapper.toDomain(record) : null;
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async save(quote: PriceQuote): Promise<void> {
    const data = PrismaPriceQuoteMapper.toPersistence(quote);

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.priceQuote.create({
          data: {
            id: data.id,
            organizationId: data.organizationId,
            branchId: data.branchId,
            isPolicyConfigured: data.isPolicyConfigured,
            purpose: data.purpose,
            fulfillmentType: data.fulfillmentType,
            requestedByUserId: data.requestedByUserId,
            cartId: data.cartId,
            usageReservationKey: data.usageReservationKey,
            idempotencyKey: data.idempotencyKey,
            requestFingerprint: data.requestFingerprint,
            status: data.status,
            currency: data.currency,
            itemsSubtotalInToman: data.itemsSubtotalInToman,
            lineDiscountsTotalInToman: data.lineDiscountsTotalInToman,
            orderDiscountsTotalInToman: data.orderDiscountsTotalInToman,
            discountsTotalInToman: data.discountsTotalInToman,
            discountedItemsSubtotalInToman: data.discountedItemsSubtotalInToman,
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

        for (const promo of data.appliedPromotions) {
          await tx.priceQuoteAppliedPromotion.create({
            data: {
              id: promo.id,
              quoteId: promo.quoteId,
              promotionId: promo.promotionId,
              promotionName: promo.promotionName,
              promotionVersion: promo.promotionVersion,
              campaignId: promo.campaignId,
              campaignName: promo.campaignName,
              activationSource: promo.activationSource,
              couponId: promo.couponId,
              couponCode: promo.couponCode,
              targetType: promo.targetType,
              effectType: promo.effectType,
              percentageBps: promo.percentageBps,
              fixedAmountInToman: promo.fixedAmountInToman,
              applicationBasis: promo.applicationBasis,
              maxDiscountAmountInToman: promo.maxDiscountAmountInToman,
              priority: promo.priority,
              stackingMode: promo.stackingMode,
              exclusivityGroup: promo.exclusivityGroup,
              discountAmountInToman: promo.discountAmountInToman,
              applicationOrder: promo.applicationOrder,
              lineAllocations:
                promo.lineAllocations.length > 0
                  ? {
                      create: promo.lineAllocations,
                    }
                  : undefined,
            },
          });
        }
      });
    } catch (error) {
      if (
        quote.requestedByUserId !== null &&
        quote.idempotencyKey !== null &&
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new DuplicatePriceQuoteIdempotencyError(
          quote.requestedByUserId,
          quote.idempotencyKey,
        );
      }
      throw normalizePrismaError(error);
    }
  }
}
