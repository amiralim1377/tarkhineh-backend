import { ApiProperty } from '@nestjs/swagger';
import type { BranchMenuItemReadModel } from '../../../../application/queries/branch-menu-item.read-model.js';
import {
  BRANCH_MENU_ITEM_STATUS,
  type BranchMenuItemStatus,
} from '../../../../domain/types/branch-menu-item-status.js';
import {
  BRANCH_MENU_ITEM_AVAILABILITY,
  type BranchMenuItemAvailability,
} from '../../../../domain/types/branch-menu-item-availability.js';
import {
  MENU_ITEM_STATUS,
  type MenuItemStatus,
} from '../../../../domain/types/menu-item-status.js';

export class BranchMenuItemDetailsResponseDto {
  @ApiProperty({
    example: null,
    nullable: true,
  })
  readonly ownerBranchId: string | null;

  @ApiProperty({
    example: 'کباب مخصوص',
  })
  readonly nameFa: string;

  @ApiProperty({
    example: 'Special Kebab',
    nullable: true,
  })
  readonly nameEn: string | null;

  @ApiProperty({
    example: 'کباب مخصوص با برنج ایرانی',
    nullable: true,
  })
  readonly descriptionFa: string | null;

  @ApiProperty({
    example: 'Special kebab served with Iranian rice',
    nullable: true,
  })
  readonly descriptionEn: string | null;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  readonly imageId: string | null;

  @ApiProperty({
    example: 530000,
  })
  readonly basePriceInToman: number;

  @ApiProperty({
    enum: Object.values(MENU_ITEM_STATUS),
  })
  readonly status: MenuItemStatus;

  constructor(menuItem: BranchMenuItemReadModel['menuItem']) {
    this.ownerBranchId = menuItem.ownerBranchId;
    this.nameFa = menuItem.nameFa;
    this.nameEn = menuItem.nameEn;
    this.descriptionFa = menuItem.descriptionFa;
    this.descriptionEn = menuItem.descriptionEn;
    this.imageId = menuItem.imageId;
    this.basePriceInToman = menuItem.basePriceInToman;
    this.status = menuItem.status;
  }
}

export class BranchMenuItemReadResponseDto {
  @ApiProperty({
    description: 'Branch Menu Item assignment identifier.',
  })
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty()
  readonly menuItemId: string;

  @ApiProperty({
    example: null,
    nullable: true,
  })
  readonly priceOverrideInToman: number | null;

  @ApiProperty({
    example: 530000,
  })
  readonly effectivePriceInToman: number;

  @ApiProperty({
    enum: Object.values(BRANCH_MENU_ITEM_STATUS),
  })
  readonly status: BranchMenuItemStatus;

  @ApiProperty({
    enum: Object.values(BRANCH_MENU_ITEM_AVAILABILITY),
  })
  readonly availability: BranchMenuItemAvailability;

  @ApiProperty({
    type: BranchMenuItemDetailsResponseDto,
  })
  readonly menuItem: BranchMenuItemDetailsResponseDto;

  @ApiProperty({
    type: Date,
    format: 'date-time',
  })
  readonly createdAt: Date;

  @ApiProperty({
    type: Date,
    format: 'date-time',
  })
  readonly updatedAt: Date;

  constructor(readModel: BranchMenuItemReadModel) {
    this.id = readModel.id;
    this.organizationId = readModel.organizationId;
    this.branchId = readModel.branchId;
    this.menuItemId = readModel.menuItemId;
    this.priceOverrideInToman = readModel.priceOverrideInToman;
    this.effectivePriceInToman = readModel.effectivePriceInToman;
    this.status = readModel.status;
    this.availability = readModel.availability;

    this.menuItem = new BranchMenuItemDetailsResponseDto(readModel.menuItem);

    this.createdAt = readModel.createdAt;
    this.updatedAt = readModel.updatedAt;
  }

  static from(
    readModel: BranchMenuItemReadModel,
  ): BranchMenuItemReadResponseDto {
    return new BranchMenuItemReadResponseDto(readModel);
  }
}
