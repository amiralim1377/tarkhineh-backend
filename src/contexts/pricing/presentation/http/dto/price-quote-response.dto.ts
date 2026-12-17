import { ApiProperty } from '@nestjs/swagger';
import type {
  AppliedChargeContractView,
  AppliedPromotionContractView,
  PriceBreakdownContractView,
  PricedLineItemContractView,
  PriceQuoteContractView,
  PricingCouponOutcomeContractView,
  PromotionLineAllocationContractView,
  TaxSummaryContractView,
} from '../../../contracts/pricing-quote.contract.js';
import type { ChargeType } from '../../../domain/types/charge-type.type.js';
import type { FulfillmentType } from '../../../domain/types/fulfillment-type.type.js';
import type { PriceQuoteStatus } from '../../../domain/types/price-quote-status.type.js';
import type { PriceSource } from '../../../domain/types/price-source.type.js';
import type { PricingCurrency } from '../../../domain/types/pricing-currency.type.js';
import type { QuotePurpose } from '../../../domain/types/quote-purpose.type.js';
import type { RoundingMode } from '../../../domain/types/rounding-mode.type.js';
import type { TaxCalculationBasis } from '../../../domain/types/tax-calculation-basis.type.js';

export class PricedLineItemResponseDto {
  @ApiProperty()
  readonly branchMenuItemId: string;

  @ApiProperty({ nullable: true })
  readonly menuItemId: string | null;

  @ApiProperty()
  readonly quantity: number;

  @ApiProperty({ nullable: true })
  readonly basePriceInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly branchOverridePriceInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly effectiveUnitPriceInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly priceSource: PriceSource | null;

  @ApiProperty({ nullable: true })
  readonly lineTotalInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly lineDiscountTotalInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly orderDiscountAllocatedInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly totalDiscountInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly discountedLineTotalInToman: number | null;

  @ApiProperty()
  readonly isOrderable: boolean;

  @ApiProperty()
  readonly includedInSubtotal: boolean;

  @ApiProperty({ nullable: true })
  readonly unavailableReason: string | null;

  constructor(line: PricedLineItemContractView) {
    this.branchMenuItemId = line.branchMenuItemId;
    this.menuItemId = line.menuItemId;
    this.quantity = line.quantity;
    this.basePriceInToman = line.basePriceInToman;
    this.branchOverridePriceInToman = line.branchOverridePriceInToman;
    this.effectiveUnitPriceInToman = line.effectiveUnitPriceInToman;
    this.priceSource = line.priceSource;
    this.lineTotalInToman = line.lineTotalInToman;
    this.lineDiscountTotalInToman = line.lineDiscountTotalInToman;
    this.orderDiscountAllocatedInToman = line.orderDiscountAllocatedInToman;
    this.totalDiscountInToman = line.totalDiscountInToman;
    this.discountedLineTotalInToman = line.discountedLineTotalInToman;
    this.isOrderable = line.isOrderable;
    this.includedInSubtotal = line.includedInSubtotal;
    this.unavailableReason = line.unavailableReason;
  }

  static from(line: PricedLineItemContractView): PricedLineItemResponseDto {
    return new PricedLineItemResponseDto(line);
  }
}

export class PromotionLineAllocationResponseDto {
  @ApiProperty()
  readonly branchMenuItemId: string;

  @ApiProperty()
  readonly allocatedDiscountInToman: number;

  constructor(allocation: PromotionLineAllocationContractView) {
    this.branchMenuItemId = allocation.branchMenuItemId;
    this.allocatedDiscountInToman = allocation.allocatedDiscountInToman;
  }

  static from(
    allocation: PromotionLineAllocationContractView,
  ): PromotionLineAllocationResponseDto {
    return new PromotionLineAllocationResponseDto(allocation);
  }
}

export class AppliedPromotionResponseDto {
  @ApiProperty()
  readonly promotionId: string;

  @ApiProperty()
  readonly promotionName: string;

  @ApiProperty()
  readonly promotionVersion: number;

  @ApiProperty({ nullable: true })
  readonly campaignId: string | null;

  @ApiProperty({ nullable: true })
  readonly campaignName: string | null;

  @ApiProperty({ enum: ['AUTOMATIC', 'COUPON'] })
  readonly activationSource: 'AUTOMATIC' | 'COUPON';

  @ApiProperty({ nullable: true })
  readonly couponId: string | null;

  @ApiProperty({ nullable: true })
  readonly couponCode: string | null;

  @ApiProperty({ enum: ['PRODUCT', 'CATEGORY', 'ORDER'] })
  readonly targetType: 'PRODUCT' | 'CATEGORY' | 'ORDER';

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  readonly effectType: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @ApiProperty({ nullable: true })
  readonly percentageBps: number | null;

  @ApiProperty({ nullable: true })
  readonly fixedAmountInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly applicationBasis:
    | 'PER_ELIGIBLE_UNIT'
    | 'ONCE_PER_ELIGIBLE_LINE'
    | 'ONCE_PER_ORDER'
    | null;

  @ApiProperty({ nullable: true })
  readonly maxDiscountAmountInToman: number | null;

  @ApiProperty()
  readonly discountAmountInToman: number;

  @ApiProperty({ type: [PromotionLineAllocationResponseDto] })
  readonly lineAllocations: PromotionLineAllocationResponseDto[];

  constructor(promo: AppliedPromotionContractView) {
    this.promotionId = promo.promotionId;
    this.promotionName = promo.promotionName;
    this.promotionVersion = promo.promotionVersion;
    this.campaignId = promo.campaignId;
    this.campaignName = promo.campaignName;
    this.activationSource = promo.activationSource;
    this.couponId = promo.couponId;
    this.couponCode = promo.couponCode;
    this.targetType = promo.targetType;
    this.effectType = promo.effectType;
    this.percentageBps = promo.percentageBps;
    this.fixedAmountInToman = promo.fixedAmountInToman;
    this.applicationBasis = promo.applicationBasis;
    this.maxDiscountAmountInToman = promo.maxDiscountAmountInToman;
    this.discountAmountInToman = promo.discountAmountInToman;
    this.lineAllocations = promo.lineAllocations.map((allocation) =>
      PromotionLineAllocationResponseDto.from(allocation),
    );
  }

  static from(
    promo: AppliedPromotionContractView,
  ): AppliedPromotionResponseDto {
    return new AppliedPromotionResponseDto(promo);
  }
}

export class PricingCouponOutcomeResponseDto {
  @ApiProperty()
  readonly submittedCode: string;

  @ApiProperty({ nullable: true })
  readonly normalizedCode: string | null;

  @ApiProperty({ nullable: true })
  readonly couponId: string | null;

  @ApiProperty({ nullable: true })
  readonly promotionId: string | null;

  @ApiProperty()
  readonly isValid: boolean;

  @ApiProperty()
  readonly applied: boolean;

  @ApiProperty()
  readonly deduplicatedWithAutomatic: boolean;

  @ApiProperty({ nullable: true })
  readonly rejectionReason: string | null;

  constructor(outcome: PricingCouponOutcomeContractView) {
    this.submittedCode = outcome.submittedCode;
    this.normalizedCode = outcome.normalizedCode;
    this.couponId = outcome.couponId;
    this.promotionId = outcome.promotionId;
    this.isValid = outcome.isValid;
    this.applied = outcome.applied;
    this.deduplicatedWithAutomatic = outcome.deduplicatedWithAutomatic;
    this.rejectionReason = outcome.rejectionReason;
  }

  static from(
    outcome: PricingCouponOutcomeContractView,
  ): PricingCouponOutcomeResponseDto {
    return new PricingCouponOutcomeResponseDto(outcome);
  }
}

export class AppliedChargeResponseDto {
  @ApiProperty()
  readonly code: string;

  @ApiProperty()
  readonly type: ChargeType;

  @ApiProperty()
  readonly label: string;

  @ApiProperty()
  readonly amountInToman: number;

  @ApiProperty()
  readonly taxable: boolean;

  constructor(charge: AppliedChargeContractView) {
    this.code = charge.code;
    this.type = charge.type;
    this.label = charge.label;
    this.amountInToman = charge.amountInToman;
    this.taxable = charge.taxable;
  }

  static from(charge: AppliedChargeContractView): AppliedChargeResponseDto {
    return new AppliedChargeResponseDto(charge);
  }
}

export class TaxSummaryResponseDto {
  @ApiProperty()
  readonly rateBasisPoints: number;

  @ApiProperty()
  readonly basis: TaxCalculationBasis;

  @ApiProperty()
  readonly roundingMode: RoundingMode;

  @ApiProperty()
  readonly taxableAmountInToman: number;

  @ApiProperty()
  readonly taxAmountInToman: number;

  constructor(tax: TaxSummaryContractView) {
    this.rateBasisPoints = tax.rateBasisPoints;
    this.basis = tax.basis;
    this.roundingMode = tax.roundingMode;
    this.taxableAmountInToman = tax.taxableAmountInToman;
    this.taxAmountInToman = tax.taxAmountInToman;
  }

  static from(tax: TaxSummaryContractView): TaxSummaryResponseDto {
    return new TaxSummaryResponseDto(tax);
  }
}

export class PriceBreakdownResponseDto {
  @ApiProperty()
  readonly currency: PricingCurrency;

  @ApiProperty()
  readonly itemsSubtotalInToman: number;

  @ApiProperty()
  readonly lineDiscountsTotalInToman: number;

  @ApiProperty()
  readonly orderDiscountsTotalInToman: number;

  @ApiProperty()
  readonly discountsTotalInToman: number;

  @ApiProperty()
  readonly discountedItemsSubtotalInToman: number;

  @ApiProperty({ type: [AppliedPromotionResponseDto] })
  readonly appliedPromotions: AppliedPromotionResponseDto[];

  @ApiProperty({ type: [AppliedChargeResponseDto] })
  readonly charges: AppliedChargeResponseDto[];

  @ApiProperty()
  readonly chargesTotalInToman: number;

  @ApiProperty({ type: TaxSummaryResponseDto })
  readonly tax: TaxSummaryResponseDto;

  @ApiProperty()
  readonly finalTotalInToman: number;

  @ApiProperty()
  readonly orderableItemsCount: number;

  @ApiProperty()
  readonly unavailableItemsCount: number;

  @ApiProperty()
  readonly totalQuantity: number;

  constructor(breakdown: PriceBreakdownContractView) {
    this.currency = breakdown.currency;
    this.itemsSubtotalInToman = breakdown.itemsSubtotalInToman;
    this.lineDiscountsTotalInToman = breakdown.lineDiscountsTotalInToman;
    this.orderDiscountsTotalInToman = breakdown.orderDiscountsTotalInToman;
    this.discountsTotalInToman = breakdown.discountsTotalInToman;
    this.discountedItemsSubtotalInToman =
      breakdown.discountedItemsSubtotalInToman;
    this.appliedPromotions = breakdown.appliedPromotions.map((promo) =>
      AppliedPromotionResponseDto.from(promo),
    );
    this.charges = breakdown.charges.map((charge) =>
      AppliedChargeResponseDto.from(charge),
    );
    this.chargesTotalInToman = breakdown.chargesTotalInToman;
    this.tax = TaxSummaryResponseDto.from(breakdown.tax);
    this.finalTotalInToman = breakdown.finalTotalInToman;
    this.orderableItemsCount = breakdown.orderableItemsCount;
    this.unavailableItemsCount = breakdown.unavailableItemsCount;
    this.totalQuantity = breakdown.totalQuantity;
  }

  static from(breakdown: PriceBreakdownContractView): PriceBreakdownResponseDto {
    return new PriceBreakdownResponseDto(breakdown);
  }
}

export class PriceQuoteResponseDto {
  @ApiProperty()
  readonly quoteId: string;

  @ApiProperty({ nullable: true })
  readonly organizationId: string | null;

  @ApiProperty({ nullable: true })
  readonly branchId: string | null;

  @ApiProperty({
    description:
      'True when calculated against an explicitly persisted BranchPricingPolicy; false when using the unconfigured zero-tax/zero-charge baseline.',
  })
  readonly isPolicyConfigured: boolean;

  @ApiProperty()
  readonly purpose: QuotePurpose;

  @ApiProperty()
  readonly fulfillmentType: FulfillmentType;

  @ApiProperty()
  readonly status: PriceQuoteStatus;

  @ApiProperty({ type: [PricingCouponOutcomeResponseDto] })
  readonly couponOutcomes: PricingCouponOutcomeResponseDto[];

  @ApiProperty({ type: [PricedLineItemResponseDto] })
  readonly lines: PricedLineItemResponseDto[];

  @ApiProperty({ type: PriceBreakdownResponseDto })
  readonly breakdown: PriceBreakdownResponseDto;

  @ApiProperty()
  readonly createdAt: Date;

  constructor(quote: PriceQuoteContractView) {
    this.quoteId = quote.quoteId;
    this.organizationId = quote.organizationId;
    this.branchId = quote.branchId;
    this.isPolicyConfigured = quote.isPolicyConfigured;
    this.purpose = quote.purpose;
    this.fulfillmentType = quote.fulfillmentType;
    this.status = quote.status;
    this.couponOutcomes = quote.couponOutcomes.map((outcome) =>
      PricingCouponOutcomeResponseDto.from(outcome),
    );
    this.lines = quote.lines.map((line) => PricedLineItemResponseDto.from(line));
    this.breakdown = PriceBreakdownResponseDto.from(quote.breakdown);
    this.createdAt = quote.createdAt;
  }

  static from(quote: PriceQuoteContractView): PriceQuoteResponseDto {
    return new PriceQuoteResponseDto(quote);
  }
}
