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
  PriceQuoteContractView,
  PricingExplicitChargeRequest,
  PricingQuoteLineRequest,
  PricingQuoteService,
} from '../../contracts/pricing-quote.contract.js';
import type { ExplicitChargeInput } from '../../domain/entities/branch-pricing-policy.entity.js';
import { PriceQuote } from '../../domain/entities/price-quote.entity.js';
import {
  PricingCalculationDomainService,
  type CalculatePriceQuoteLineInput,
  type PricedOfferingSource,
  type TaxOverrideInput,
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
import { PricingBranchNotFoundError } from '../errors/pricing-branch-not-found.error.js';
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

export interface PreviewQuoteApplicationInput {
  readonly branchId: string;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly allowNonOrderableItems?: boolean;
  readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
  readonly taxOverride?: TaxOverrideInput | null;
  readonly items: readonly PricingQuoteLineRequest[];
}

export interface IssueQuoteApplicationInput {
  readonly branchId: string;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly cartId?: string | null;
  readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
  readonly taxOverride?: TaxOverrideInput | null;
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

    const branchId = input.branchId;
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

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary?.organizationId ?? null,
      branchId,
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType: input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED,
      cartId: input.cartId ?? null,
      allowNonOrderableItems: true,
      lines: lineInputs,
      branchPolicy,
      explicitCharges: this.toExplicitCharges(input.explicitCharges),
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now: this.clock.now(),
    });

    return PricingReadModelMapper.toQuoteContractView(quote);
  }

  async previewQuote(
    input: PreviewQuoteApplicationInput,
  ): Promise<PriceQuoteContractView> {
    const branchId = input.branchId.trim();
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

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      purpose: input.purpose ?? QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType: input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED,
      allowNonOrderableItems: input.allowNonOrderableItems ?? false,
      lines: lineInputs,
      branchPolicy,
      explicitCharges: this.toExplicitCharges(input.explicitCharges),
      taxOverride: input.taxOverride ?? null,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now: this.clock.now(),
    });

    return PricingReadModelMapper.toQuoteContractView(quote);
  }

  async issueOrderQuote(
    input: IssueOrderQuoteContractInput,
  ): Promise<PriceQuoteContractView> {
    return this.issueQuote({
      branchId: input.branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: input.fulfillmentType,
      requestedByUserId: input.requestedByUserId,
      cartId: input.cartId,
      explicitCharges: input.explicitCharges,
      items: input.items,
    });
  }

  async issueQuote(
    input: IssueQuoteApplicationInput,
  ): Promise<PriceQuoteContractView> {
    const branchId = input.branchId.trim();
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

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      purpose: input.purpose ?? QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED,
      requestedByUserId: input.requestedByUserId ?? null,
      cartId: input.cartId ?? null,
      allowNonOrderableItems: false,
      lines: lineInputs,
      branchPolicy,
      explicitCharges: this.toExplicitCharges(input.explicitCharges),
      taxOverride: input.taxOverride ?? null,
      status: PRICE_QUOTE_STATUS.ISSUED,
      now: this.clock.now(),
    });

    await this.quoteRepository.save(quote);

    this.logger.info('Price quote issued', {
      event: 'pricing.quote.issued',
      context: 'pricing',
      quoteId: quote.id,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      purpose: quote.purpose,
      finalTotalInToman: quote.breakdown.finalTotal.amountInToman,
    });

    return PricingReadModelMapper.toQuoteContractView(quote);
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

      const unavailableReason = this.resolveUnavailableReason(offering);
      const source: PricedOfferingSource = {
        branchMenuItemId: offering.branchMenuItemId,
        menuItemId: offering.menuItemId,
        organizationId: offering.organizationId,
        branchId: offering.branchId,
        basePriceInToman: offering.basePriceInToman,
        priceOverrideInToman: offering.priceOverrideInToman,
        isOrderable: unavailableReason === null,
        unavailableReason,
      };

      return {
        branchMenuItemId: item.branchMenuItemId,
        quantity: item.quantity,
        offering: source,
      };
    });
  }

  private resolveUnavailableReason(
    offering: PricingMenuOffering,
  ): string | null {
    if (!offering.isOrganizationActive) {
      return 'ORGANIZATION_INACTIVE';
    }
    if (!offering.isBranchActive) {
      return 'BRANCH_INACTIVE';
    }
    if (!offering.isBranchMenuItemActive) {
      return 'BRANCH_MENU_ITEM_INACTIVE';
    }
    if (!offering.isMenuItemActive) {
      return 'MENU_ITEM_INACTIVE';
    }
    if (!offering.isAvailable) {
      return 'ITEM_UNAVAILABLE';
    }
    return null;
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
