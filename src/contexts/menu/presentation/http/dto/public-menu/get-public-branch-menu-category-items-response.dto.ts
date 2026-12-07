import { ApiProperty } from '@nestjs/swagger';
import type { PublicBranchMenuItemReadModel } from '../../../../application/queries/public-menu.read-model.js';
import type { GetPublicBranchMenuCategoryItemsResult } from '../../../../application/queries/get-public-branch-menu-category-items/get-public-branch-menu-category-items.query.js';
import {
  BRANCH_MENU_ITEM_AVAILABILITY,
  type BranchMenuItemAvailability,
} from '../../../../domain/types/branch-menu-item-availability.js';
import { PaginationResponseDto } from '../../../../../../shared/presentation/http/dto/pagination-response.dto.js';

export class PublicBranchMenuItemResponseDto {
  @ApiProperty({
    description: 'Branch menu item assignment identifier.',
  })
  readonly branchMenuItemId: string;

  @ApiProperty({
    description: 'Underlying menu item identifier.',
  })
  readonly menuItemId: string;

  @ApiProperty({
    example: 'چلو کباب کوبیده',
  })
  readonly nameFa: string;

  @ApiProperty({
    example: 'Koobideh Kebab with Rice',
    nullable: true,
  })
  readonly nameEn: string | null;

  @ApiProperty({
    example: 'دو سیخ کباب کوبیده همراه برنج',
    nullable: true,
  })
  readonly descriptionFa: string | null;

  @ApiProperty({
    example: 'Two skewers of koobideh kebab served with rice',
    nullable: true,
  })
  readonly descriptionEn: string | null;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  readonly imageId: string | null;

  @ApiProperty({
    description: 'Final branch selling price in Toman.',
    example: 300000,
    minimum: 1,
  })
  readonly priceInToman: number;

  @ApiProperty({
    enum: Object.values(BRANCH_MENU_ITEM_AVAILABILITY),
    example: BRANCH_MENU_ITEM_AVAILABILITY.AVAILABLE,
  })
  readonly availability: BranchMenuItemAvailability;

  @ApiProperty({
    example: 0,
    minimum: 0,
  })
  readonly displayOrder: number;

  constructor(readModel: PublicBranchMenuItemReadModel) {
    this.branchMenuItemId = readModel.branchMenuItemId;
    this.menuItemId = readModel.menuItemId;

    this.nameFa = readModel.nameFa;
    this.nameEn = readModel.nameEn;

    this.descriptionFa = readModel.descriptionFa;
    this.descriptionEn = readModel.descriptionEn;

    this.imageId = readModel.imageId;
    this.priceInToman = readModel.priceInToman;
    this.availability = readModel.availability;
    this.displayOrder = readModel.displayOrder;
  }

  static from(
    readModel: PublicBranchMenuItemReadModel,
  ): PublicBranchMenuItemResponseDto {
    return new PublicBranchMenuItemResponseDto(readModel);
  }
}

export class GetPublicBranchMenuCategoryItemsResponseDto {
  @ApiProperty({
    type: [PublicBranchMenuItemResponseDto],
  })
  readonly items: PublicBranchMenuItemResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  constructor(result: GetPublicBranchMenuCategoryItemsResult) {
    this.items = result.items.map((item) =>
      PublicBranchMenuItemResponseDto.from(item),
    );

    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: GetPublicBranchMenuCategoryItemsResult,
  ): GetPublicBranchMenuCategoryItemsResponseDto {
    return new GetPublicBranchMenuCategoryItemsResponseDto(result);
  }
}
