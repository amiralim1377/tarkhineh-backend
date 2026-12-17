import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import type {
  CalculateCartQuoteContractInput,
  IssueOrderQuoteContractInput,
  IssueOrderQuoteCouponReservationInput,
  PriceQuoteContractView,
  PricingExplicitChargeRequest,
  PricingQuoteLineRequest,
  PricingQuoteService,
} from '../../contracts/pricing-quote.contract.js';
import type { ExplicitChargeInput } from '../../domain/entities/branch-pricing-policy.entity.js';
import { PriceQuote } from '../../domain/entities/price-quote.entity.js';
import { InvalidPricingDataError } from '../../domain/errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../../domain/errors/pricing-error-code.js';
import {
  PricingCalculationDomainService,
  type CalculatePriceQuoteLineInput,
  type PricedOfferingSource,
  type PricingDiscountInstructionInput,
} from '../../domain/services/pricing-calculation.domain-service.js';
import {
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../../domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../domain/types/price-quote-status.type.js';
import {
  QUOTE_PURPOSE,
  type QuotePurpose,
} from '../../domain/types/quote-purpose.type.js';
import { BranchPricingPolicyNotConfiguredError } from '../errors/branch-pricing-policy-not-configured.error.js';
import { PricingBranchNotFoundError } from '../errors/pricing-branch-not-found.error.js';
import { PricingPromotionCouponRejectedError } from '../errors/pricing-promotion-coupon-rejected.error.js';
import { PricingReadModelMapper } from '../mappers/pricing-read-model.mapper.js';
import {
  BRANCH_PRICING_POLICY_REPOSITORY_PORT,
  type BranchPricingPolicyRepository,
} from '../ports/branch-pricing-policy.repository.port.js';
import {
  PRICE_QUOTE_REPOSITORY_PORT,
  type PriceQuoteRepository,
} from '../ports/price-quote.repository.port.js';
import {
  PRICING_MENU_READ_PORT,
  type PricingMenuOffering,
  type PricingMenuReadPort,
} from '../ports/pricing-menu-read.port.js';
import {
  PRICING_PROMOTION_EVALUATION_PORT,
  type PricingCouponOutcome,
  type PricingPromotionEvaluationPort,
} from '../ports/pricing-promotion-evaluation.port.js';

export interface PreviewQuoteApplicationInput {
  readonly branchId: string;
  readonly customerId?: string | null;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly allowNonOrderableItems?: boolean;
  readonly couponCodes?: readonly string[];
  readonly items: readonly PricingQuoteLineRequest[];
}

export interface IssueQuoteApplicationInput {
  readonly branchId: string;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly cartId?: string | null;
  readonly couponCodes?: readonly string[];
  readonly couponReservation?: IssueOrderQuoteCouponReservationInput;
  readonly items: readonly PricingQuoteLineRequest[];
}

@Injectable()
export class PricingQuoteApplicationService implements PricingQuoteService {
  private readonly calculationService = new PricingCalculationDomainService();

  constructor(
    @Inject(PRICING_MENU_READ_PORT)
    private readonly menuReadPort: PricingMenuReadPort,
    @Inject(BRANCH_PRICING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: BranchPricingPolicyRepository,
    @Inject(PRICE_QUOTE_REPOSITORY_PORT)
    private readonly quoteRepository: PriceQuoteRepository,
    @Inject(PRICING_PROMOTION_EVALUATION_PORT)
    private readonly promotionPort: PricingPromotionEvaluationPort,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  createEmptyQuote(): PriceQuoteContractView {
    return PricingReadModelMapper.toQuoteContractView(
      PriceQuote.empty(this.clock.now()),
    );
  }

  async calculateCartQuote(
    input: CalculateCartQuoteContractInput,
  ): Promise<PriceQuoteContractView> {
    if (input.branchId === null && input.items.length === 0) {
      return this.createEmptyQuote();
    }

    const now = this.clock.now();
    const branchId = input.branchId;
    const fulfillmentType = input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;
    const itemIds = input.items.map((item) => item.branchMenuItemId);

    const [offeringsById, branchSummary, branchPolicy] = await Promise.all([
      itemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(itemIds)
        : Promise.resolve(new Map<string, PricingMenuOffering>()),
      branchId !== null
        ? this.menuReadPort.findBranchSummary(branchId)
        : Promise.resolve(null),
      branchId !== null
        ? this.policyRepository.findByBranchId(branchId)
        : Promise.resolve(null),
    ]);

    const lineInputs = this.toCalculationLineInputs(input.items, offeringsById);

    let discountInstructions: readonly PricingDiscountInstructionInput[] = [];
    let couponOutcomes: readonly PricingCouponOutcome[] = [];

    if (branchId !== null && branchSummary !== null) {
      const baseEval = this.calculationService.resolveEvaluationContext({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        allowNonOrderableItems: true,
        lines: lineInputs,
      });

      if (baseEval.orderableItemsCount > 0 || input.couponCodes?.length) {
        const promoEval = await this.promotionPort.evaluatePromotions({
          organizationId: branchSummary.organizationId,
          branchId: branchSummary.branchId,
          fulfillmentType,
          customerId: input.customerId ?? null,
          itemsSubtotalInToman: baseEval.itemsSubtotalInToman,
          lines: baseEval.lines,
          couponCodes: input.couponCodes,
          evaluatedAt: now,
        });
        discountInstructions = promoEval.instructions;
        couponOutcomes = promoEval.couponOutcomes;
      }
    }

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary?.organizationId ?? null,
      branchId,
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType,
      cartId: input.cartId ?? null,
      allowNonOrderableItems: true,
      lines: lineInputs,
      branchPolicy,
      discountInstructions,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now,
    });

    return PricingReadModelMapper.toQuoteContractView(quote, couponOutcomes);
  }

  async previewQuote(
    input: PreviewQuoteApplicationInput,
  ): Promise<PriceQuoteContractView> {
    if (input.purpose === QUOTE_PURPOSE.ORDER_CHECKOUT) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUOTE_PURPOSE_INVALID,
        'ORDER_CHECKOUT quotes must be issued through the authoritative quote issuance flow.',
      );
    }

    const now = this.clock.now();
    const branchId = input.branchId.trim();
    const fulfillmentType = input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;
    const allowNonOrderableItems = input.allowNonOrderableItems ?? false;
    const itemIds = input.items.map((item) => item.branchMenuItemId);

    const [branchSummary, offeringsById, branchPolicy] = await Promise.all([
      this.menuReadPort.findBranchSummary(branchId),
      itemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(itemIds)
        : Promise.resolve(new Map<string, PricingMenuOffering>()),
      this.policyRepository.findByBranchId(branchId),
    ]);

    if (!branchSummary) {
      throw new PricingBranchNotFoundError(branchId);
    }

    const lineInputs = this.toCalculationLineInputs(input.items, offeringsById);

    const baseEval = this.calculationService.resolveEvaluationContext({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      allowNonOrderableItems,
      lines: lineInputs,
    });

    let discountInstructions: readonly PricingDiscountInstructionInput[] = [];
    let couponOutcomes: readonly PricingCouponOutcome[] = [];

    if (baseEval.orderableItemsCount > 0 || input.couponCodes?.length) {
      const promoEval = await this.promotionPort.evaluatePromotions({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        fulfillmentType,
        customerId: input.customerId ?? null,
        itemsSubtotalInToman: baseEval.itemsSubtotalInToman,
        lines: baseEval.lines,
        couponCodes: input.couponCodes,
        evaluatedAt: now,
      });
      discountInstructions = promoEval.instructions;
      couponOutcomes = promoEval.couponOutcomes;
    }

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      purpose: input.purpose ?? QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType,
      allowNonOrderableItems,
      lines: lineInputs,
      branchPolicy,
      discountInstructions,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now,
    });

    return PricingReadModelMapper.toQuoteContractView(quote, couponOutcomes);
  }

  async issueOrderQuote(
    input: IssueOrderQuoteContractInput,
  ): Promise<PriceQuoteContractView> {
    return this.persistAuthoritativeQuote({
      branchId: input.branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: input.fulfillmentType,
      requestedByUserId: input.requestedByUserId,
      cartId: input.cartId,
      explicitCharges: input.explicitCharges,
      couponCodes: input.couponCodes,
      couponReservation: input.couponReservation,
      items: input.items,
    });
  }

  async issueQuote(
    input: IssueQuoteApplicationInput,
  ): Promise<PriceQuoteContractView> {
    return this.persistAuthoritativeQuote(input);
  }

  private async persistAuthoritativeQuote(
    input: IssueQuoteApplicationInput & {
      readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
    },
  ): Promise<PriceQuoteContractView> {
    const now = this.clock.now();
    const branchId = input.branchId.trim();
    const fulfillmentType = input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;
    const itemIds = input.items.map((item) => item.branchMenuItemId);

    const [branchSummary, offeringsById, branchPolicy] = await Promise.all([
      this.menuReadPort.findBranchSummary(branchId),
      itemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(itemIds)
        : Promise.resolve(new Map<string, PricingMenuOffering>()),
      this.policyRepository.findByBranchId(branchId),
    ]);

    if (!branchSummary) {
      throw new PricingBranchNotFoundError(branchId);
    }

    if (!branchPolicy) {
      throw new BranchPricingPolicyNotConfiguredError(branchId);
    }

    const lineInputs = this.toCalculationLineInputs(input.items, offeringsById);

    const baseEval = this.calculationService.resolveEvaluationContext({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      allowNonOrderableItems: false,
      lines: lineInputs,
    });

    let discountInstructions: readonly PricingDiscountInstructionInput[] = [];
    let couponOutcomes: readonly PricingCouponOutcome[] = [];

    if (baseEval.orderableItemsCount > 0 || input.couponCodes?.length) {
      const promoEval = await this.promotionPort.evaluatePromotions({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        fulfillmentType,
        customerId: input.requestedByUserId ?? null,
        itemsSubtotalInToman: baseEval.itemsSubtotalInToman,
        lines: baseEval.lines,
        couponCodes: input.couponCodes,
        evaluatedAt: now,
      });

      for (const outcome of promoEval.couponOutcomes) {
        if (!outcome.applied && !outcome.deduplicatedWithAutomatic) {
          throw new PricingPromotionCouponRejectedError(
            outcome.submittedCode,
            outcome.rejectionReason ?? 'COUPON_NOT_APPLICABLE',
          );
        }
      }

      discountInstructions = promoEval.instructions;
      couponOutcomes = promoEval.couponOutcomes;
    }

    const tentativeQuote = this.calculationService.calculateQuote({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      purpose: input.purpose ?? QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType,
      requestedByUserId: input.requestedByUserId ?? null,
      cartId: input.cartId ?? null,
      couponUsageReservationKey: null,
      allowNonOrderableItems: false,
      lines: lineInputs,
      branchPolicy,
      explicitCharges: this.toExplicitCharges(input.explicitCharges),
      discountInstructions,
      status: PRICE_QUOTE_STATUS.ISSUED,
      now,
    });

    const appliedCouponCodesToReserve = tentativeQuote.breakdown.appliedPromotions
      .filter(
        (promo) =>
          promo.activationSource === 'COUPON' && promo.couponCode !== null,
      )
      .map((promo) => promo.couponCode!);

    const willReserveCoupons =
      Boolean(input.couponReservation) && appliedCouponCodesToReserve.length > 0;

    const quote = willReserveCoupons
      ? PriceQuote.reconstitute({
          id: tentativeQuote.id,
          organizationId: tentativeQuote.organizationId,
          branchId: tentativeQuote.branchId,
          isPolicyConfigured: tentativeQuote.isPolicyConfigured,
          purpose: tentativeQuote.purpose,
          fulfillmentType: tentativeQuote.fulfillmentType,
          requestedByUserId: tentativeQuote.requestedByUserId,
          cartId: tentativeQuote.cartId,
          couponUsageReservationKey: input.couponReservation!.reservationKey,
          lines: tentativeQuote.lines,
          breakdown: tentativeQuote.breakdown,
          status: tentativeQuote.status,
          createdAt: tentativeQuote.createdAt,
        })
      : tentativeQuote;

    let reserved = false;
    if (willReserveCoupons && input.couponReservation) {
      await this.promotionPort.reserveCoupons({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        customerId: input.requestedByUserId ?? null,
        couponCodes: appliedCouponCodesToReserve,
        reservationKey: input.couponReservation.reservationKey,
        referenceType: input.couponReservation.referenceType,
        referenceId: input.couponReservation.referenceId,
        ttlSeconds: input.couponReservation.ttlSeconds,
        now,
      });
      reserved = true;
    }

    try {
      await this.quoteRepository.save(quote);
    } catch (error) {
      if (reserved && input.couponReservation) {
        await this.promotionPort
          .releaseCoupons({
            organizationId: branchSummary.organizationId,
            reservationKey: input.couponReservation.reservationKey,
            reason: 'PRICE_QUOTE_SAVE_FAILED',
            now,
          })
          .catch(() => undefined);
      }
      throw error;
    }

    this.logger.info('Price quote issued', {
      event: 'pricing.quote.issued',
      context: 'pricing',
      quoteId: quote.id,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      purpose: quote.purpose,
      discountsTotalInToman: quote.breakdown.discountsTotal.amountInToman,
      finalTotalInToman: quote.breakdown.finalTotal.amountInToman,
    });

    return PricingReadModelMapper.toQuoteContractView(quote, couponOutcomes);
  }

  private toCalculationLineInputs(
    items: readonly PricingQuoteLineRequest[],
    offeringsById: ReadonlyMap<string, PricingMenuOffering>,
  ): readonly CalculatePriceQuoteLineInput[] {
    return items.map((item) => {
      const normalizedId = item.branchMenuItemId.trim();
      const offering = offeringsById.get(normalizedId);

      if (!offering) {
        return {
          branchMenuItemId: item.branchMenuItemId,
          quantity: item.quantity,
          offering: null,
        };
      }

      const source: PricedOfferingSource = {
        branchMenuItemId: offering.branchMenuItemId,
        menuItemId: offering.menuItemId,
        organizationId: offering.organizationId,
        branchId: offering.branchId,
        basePriceInToman: offering.basePriceInToman,
        priceOverrideInToman: offering.priceOverrideInToman,
        isOrderable: offering.isOrderable,
        unavailableReason: offering.unavailableReason,
      };

      return {
        branchMenuItemId: item.branchMenuItemId,
        quantity: item.quantity,
        offering: source,
      };
    });
  }

  private toExplicitCharges(
    charges?: readonly PricingExplicitChargeRequest[],
  ): readonly ExplicitChargeInput[] | undefined {
    if (!charges) {
      return undefined;
    }

    return charges.map((charge) => ({
      code: charge.code,
      type: charge.type,
      label: charge.label,
      amountInToman: charge.amountInToman,
      taxable: charge.taxable,
    }));
  }
}
