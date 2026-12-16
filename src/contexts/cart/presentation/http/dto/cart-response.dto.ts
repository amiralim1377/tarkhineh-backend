import { ApiProperty } from '@nestjs/swagger';

import { CartStatus } from '../../../domain/enums/cart-status.enum.js';
import type {
  CartAppliedChargeReadModel,
  CartBranchSummaryReadModel,
  CartItemReadModel,
  CartItemUnavailableReason,
  CartPricingSummaryReadModel,
  CartReadModel,
  CartTaxSummaryReadModel,
} from '../../../application/read-models/cart.read-model.js';

export class CartAppliedChargeResponseDto {
  @ApiProperty()
  readonly code: string;

  @ApiProperty()
  readonly type: string;

  @ApiProperty()
  readonly label: string;

  @ApiProperty()
  readonly amountInToman: number;

  @ApiProperty()
  readonly taxable: boolean;

  constructor(charge: CartAppliedChargeReadModel) {
    this.code = charge.code;
    this.type = charge.type;
    this.label = charge.label;
    this.amountInToman = charge.amountInToman;
    this.taxable = charge.taxable;
  }

  static from(charge: CartAppliedChargeReadModel): CartAppliedChargeResponseDto {
    return new CartAppliedChargeResponseDto(charge);
  }
}

export class CartTaxSummaryResponseDto {
  @ApiProperty()
  readonly rateBasisPoints: number;

  @ApiProperty()
  readonly basis: string;

  @ApiProperty()
  readonly roundingMode: string;

  @ApiProperty()
  readonly taxableAmountInToman: number;

  @ApiProperty()
  readonly taxAmountInToman: number;

  constructor(tax: CartTaxSummaryReadModel) {
    this.rateBasisPoints = tax.rateBasisPoints;
    this.basis = tax.basis;
    this.roundingMode = tax.roundingMode;
    this.taxableAmountInToman = tax.taxableAmountInToman;
    this.taxAmountInToman = tax.taxAmountInToman;
  }

  static from(tax: CartTaxSummaryReadModel): CartTaxSummaryResponseDto {
    return new CartTaxSummaryResponseDto(tax);
  }
}

export class CartPricingSummaryResponseDto {
  @ApiProperty()
  readonly quoteId: string;

  @ApiProperty()
  readonly currency: string;

  @ApiProperty()
  readonly subtotalInToman: number;

  @ApiProperty()
  readonly chargesTotalInToman: number;

  @ApiProperty()
  readonly taxInToman: number;

  @ApiProperty()
  readonly totalInToman: number;

  @ApiProperty({ type: [CartAppliedChargeResponseDto] })
  readonly charges: CartAppliedChargeResponseDto[];

  @ApiProperty({ type: CartTaxSummaryResponseDto })
  readonly tax: CartTaxSummaryResponseDto;

  constructor(pricing: CartPricingSummaryReadModel) {
    this.quoteId = pricing.quoteId;
    this.currency = pricing.currency;
    this.subtotalInToman = pricing.subtotalInToman;
    this.chargesTotalInToman = pricing.chargesTotalInToman;
    this.taxInToman = pricing.taxInToman;
    this.totalInToman = pricing.totalInToman;
    this.charges = pricing.charges.map((charge) =>
      CartAppliedChargeResponseDto.from(charge),
    );
    this.tax = CartTaxSummaryResponseDto.from(pricing.tax);
  }

  static from(
    pricing: CartPricingSummaryReadModel,
  ): CartPricingSummaryResponseDto {
    return new CartPricingSummaryResponseDto(pricing);
  }
}

export class CartBranchSummaryResponseDto {
  @ApiProperty()
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly nameFa: string;

  @ApiProperty({ nullable: true })
  readonly nameEn: string | null;

  @ApiProperty()
  readonly isActive: boolean;

  constructor(branch: CartBranchSummaryReadModel) {
    this.id = branch.id;
    this.organizationId = branch.organizationId;
    this.nameFa = branch.nameFa;
    this.nameEn = branch.nameEn;
    this.isActive = branch.isActive;
  }

  static from(
    branch: CartBranchSummaryReadModel,
  ): CartBranchSummaryResponseDto {
    return new CartBranchSummaryResponseDto(branch);
  }
}

export class CartItemResponseDto {
  @ApiProperty()
  readonly id: string;

  @ApiProperty()
  readonly branchMenuItemId: string;

  @ApiProperty({ nullable: true })
  readonly menuItemId: string | null;

  @ApiProperty({ nullable: true })
  readonly nameFa: string | null;

  @ApiProperty({ nullable: true })
  readonly nameEn: string | null;

  @ApiProperty({ nullable: true })
  readonly imageId: string | null;

  @ApiProperty({ minimum: 1 })
  readonly quantity: number;

  @ApiProperty({ nullable: true })
  readonly unitPriceInToman: number | null;

  @ApiProperty({ nullable: true })
  readonly lineTotalInToman: number | null;

  @ApiProperty()
  readonly isOrderable: boolean;

  @ApiProperty({
    nullable: true,
    enum: [
      'OFFERING_NOT_FOUND',
      'ORGANIZATION_INACTIVE',
      'BRANCH_INACTIVE',
      'ITEM_INACTIVE',
      'MENU_ITEM_INACTIVE',
      'ITEM_UNAVAILABLE',
    ],
  })
  readonly unavailableReason: CartItemUnavailableReason | null;

  @ApiProperty()
  readonly createdAt: Date;

  @ApiProperty()
  readonly updatedAt: Date;

  constructor(item: CartItemReadModel) {
    this.id = item.id;
    this.branchMenuItemId = item.branchMenuItemId;
    this.menuItemId = item.menuItemId;
    this.nameFa = item.nameFa;
    this.nameEn = item.nameEn;
    this.imageId = item.imageId;
    this.quantity = item.quantity;
    this.unitPriceInToman = item.unitPriceInToman;
    this.lineTotalInToman = item.lineTotalInToman;
    this.isOrderable = item.isOrderable;
    this.unavailableReason = item.unavailableReason;
    this.createdAt = item.createdAt;
    this.updatedAt = item.updatedAt;
  }

  static from(item: CartItemReadModel): CartItemResponseDto {
    return new CartItemResponseDto(item);
  }
}

export class CartResponseDto {
  @ApiProperty({ nullable: true })
  readonly id: string | null;

  @ApiProperty({ enum: ['CUSTOMER', 'GUEST'] })
  readonly ownerType: 'CUSTOMER' | 'GUEST';

  @ApiProperty({ nullable: true })
  readonly branchId: string | null;

  @ApiProperty({ type: CartBranchSummaryResponseDto, nullable: true })
  readonly branch: CartBranchSummaryResponseDto | null;

  @ApiProperty({ enum: Object.values(CartStatus) })
  readonly status: CartStatus;

  @ApiProperty({ type: [CartItemResponseDto] })
  readonly items: CartItemResponseDto[];

  @ApiProperty()
  readonly itemCount: number;

  @ApiProperty()
  readonly totalQuantity: number;

  @ApiProperty()
  readonly subtotalInToman: number;

  @ApiProperty({ type: CartPricingSummaryResponseDto })
  readonly pricing: CartPricingSummaryResponseDto;

  @ApiProperty()
  readonly hasUnavailableItems: boolean;

  @ApiProperty()
  readonly unavailableItemsCount: number;

  @ApiProperty({ nullable: true })
  readonly createdAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly updatedAt: Date | null;

  @ApiProperty({ nullable: true })
  readonly lastActivityAt: Date | null;

  constructor(readModel: CartReadModel) {
    this.id = readModel.id;
    this.ownerType = readModel.ownerType;
    this.branchId = readModel.branchId;
    this.branch = readModel.branch
      ? CartBranchSummaryResponseDto.from(readModel.branch)
      : null;
    this.status = readModel.status;
    this.items = readModel.items.map((item) => CartItemResponseDto.from(item));
    this.itemCount = readModel.itemCount;
    this.totalQuantity = readModel.totalQuantity;
    this.subtotalInToman = readModel.subtotalInToman;
    this.pricing = CartPricingSummaryResponseDto.from(readModel.pricing);
    this.hasUnavailableItems = readModel.hasUnavailableItems;
    this.unavailableItemsCount = readModel.unavailableItemsCount;
    this.createdAt = readModel.createdAt;
    this.updatedAt = readModel.updatedAt;
    this.lastActivityAt = readModel.lastActivityAt;
  }

  static from(readModel: CartReadModel): CartResponseDto {
    return new CartResponseDto(readModel);
  }
}
