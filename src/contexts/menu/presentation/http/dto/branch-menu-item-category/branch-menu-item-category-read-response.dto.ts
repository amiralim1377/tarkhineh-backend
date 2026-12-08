import { ApiProperty } from '@nestjs/swagger';
import type { BranchMenuItemCategoryReadModel } from '../../../../application/queries/branch-menu-item-category.read-model.js';
import { BranchMenuItemReadResponseDto } from '../branch-menu-item/branch-menu-item-read-response.dto.js';

export class BranchMenuItemCategoryReadResponseDto {
  @ApiProperty({
    description: 'Branch Menu Item Category assignment identifier.',
    example: '550e8400-e29b-41d4-a716-446655440003',
  })
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty()
  readonly branchMenuItemId: string;

  @ApiProperty()
  readonly branchMenuCategoryId: string;

  @ApiProperty({
    description: 'Display order of the menu item within the category.',
    example: 1,
    minimum: 0,
  })
  readonly displayOrder: number;

  @ApiProperty({
    type: BranchMenuItemReadResponseDto,
  })
  readonly branchMenuItem: BranchMenuItemReadResponseDto;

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

  constructor(readModel: BranchMenuItemCategoryReadModel) {
    this.id = readModel.id;
    this.organizationId = readModel.organizationId;
    this.branchId = readModel.branchId;
    this.branchMenuItemId = readModel.branchMenuItemId;
    this.branchMenuCategoryId = readModel.branchMenuCategoryId;
    this.displayOrder = readModel.displayOrder;

    this.branchMenuItem = BranchMenuItemReadResponseDto.from(
      readModel.branchMenuItem,
    );

    this.createdAt = readModel.createdAt;
    this.updatedAt = readModel.updatedAt;
  }

  static from(
    readModel: BranchMenuItemCategoryReadModel,
  ): BranchMenuItemCategoryReadResponseDto {
    return new BranchMenuItemCategoryReadResponseDto(readModel);
  }
}
