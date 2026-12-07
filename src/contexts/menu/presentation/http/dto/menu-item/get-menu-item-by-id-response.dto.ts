import { ApiProperty } from '@nestjs/swagger';

import type { MenuItemReadModel } from '../../../../application/queries/menu-item.read-model.js';

import {
  MENU_ITEM_STATUS,
  type MenuItemStatus,
} from '../../../../domain/types/menu-item-status.js';

export class GetMenuItemByIdResponseDto {
  @ApiProperty({
    description: 'Menu item unique identifier.',
    example: 'b1484bca-d09d-42bc-b36b-a4081aa4b0a1',
  })
  readonly id!: string;

  @ApiProperty({
    description: 'Organization unique identifier.',
    example: 'f19524df-8a26-4115-9731-e32a03ad83a5',
  })
  readonly organizationId!: string;

  @ApiProperty({
    description:
      'Owning branch identifier. Null for organization-owned menu items.',
    example: null,
    nullable: true,
  })
  readonly ownerBranchId!: string | null;

  @ApiProperty({
    description: 'Menu item name in Persian.',
    example: 'پیتزا مخصوص',
  })
  readonly nameFa!: string;

  @ApiProperty({
    description: 'Menu item name in English.',
    example: 'Special Pizza',
    nullable: true,
  })
  readonly nameEn!: string | null;

  @ApiProperty({
    description: 'Menu item description in Persian.',
    example: 'پیتزا مخصوص با پنیر و قارچ',
    nullable: true,
  })
  readonly descriptionFa!: string | null;

  @ApiProperty({
    description: 'Menu item description in English.',
    example: 'Special pizza with cheese and mushrooms',
    nullable: true,
  })
  readonly descriptionEn!: string | null;

  @ApiProperty({
    description: 'Menu item image identifier.',
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  readonly imageId!: string | null;

  @ApiProperty({
    description: 'Menu item base price in Toman.',
    example: 450000,
    minimum: 1,
  })
  readonly basePriceInToman!: number;

  @ApiProperty({
    description: 'Menu item status.',
    enum: Object.values(MENU_ITEM_STATUS),
    example: MENU_ITEM_STATUS.ACTIVE,
  })
  readonly status!: MenuItemStatus;

  @ApiProperty({
    description: 'Menu item creation timestamp.',
    type: String,
    format: 'date-time',
  })
  readonly createdAt!: Date;

  @ApiProperty({
    description: 'Menu item last update timestamp.',
    type: String,
    format: 'date-time',
  })
  readonly updatedAt!: Date;

  constructor(model: MenuItemReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.ownerBranchId = model.ownerBranchId;
    this.nameFa = model.nameFa;
    this.nameEn = model.nameEn;
    this.descriptionFa = model.descriptionFa;
    this.descriptionEn = model.descriptionEn;
    this.imageId = model.imageId;
    this.basePriceInToman = model.basePriceInToman;
    this.status = model.status;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(model: MenuItemReadModel): GetMenuItemByIdResponseDto {
    return new GetMenuItemByIdResponseDto(model);
  }
}
