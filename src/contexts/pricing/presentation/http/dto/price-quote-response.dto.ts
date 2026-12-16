import { ApiProperty } from '@nestjs/swagger';
import type {
  AppliedChargeContractView,
  PriceBreakdownContractView,
  PricedLineItemContractView,
  PriceQuoteContractView,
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
    this.isOrderable = line.isOrderable;
    this.includedInSubtotal = line.includedInSubtotal;
    this.unavailableReason = line.unavailableReason;
  }

  static from(line: PricedLineItemContractView): PricedLineItemResponseDto {
    return new PricedLineItemResponseDto(line);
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
    this.lines = quote.lines.map((line) => PricedLineItemResponseDto.from(line));
    this.breakdown = PriceBreakdownResponseDto.from(quote.breakdown);
    this.createdAt = quote.createdAt;
  }

  static from(quote: PriceQuoteContractView): PriceQuoteResponseDto {
    return new PriceQuoteResponseDto(quote);
  }
}
