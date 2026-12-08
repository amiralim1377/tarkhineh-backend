import { ApiProperty } from '@nestjs/swagger';
import type { BranchMenuCategoryReadModel } from '../../../../application/queries/branch-menu-category.read-model.js';
import {
  MENU_CATEGORY_STATUS,
  type MenuCategoryStatus,
} from '../../../../domain/types/menu-category-status.js';

export class BranchMenuCategoryCategoryResponseDto {
  @ApiProperty({
    example: 'غذاهای ایرانی',
  })
  readonly nameFa: string;

  @ApiProperty({
    example: 'Iranian Food',
    nullable: true,
  })
  readonly nameEn: string | null;

  @ApiProperty({
    example: 'انواع غذاهای اصیل ایرانی',
    nullable: true,
  })
  readonly descriptionFa: string | null;

  @ApiProperty({
    example: 'Traditional Iranian dishes',
    nullable: true,
  })
  readonly descriptionEn: string | null;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  readonly imageId: string | null;

  @ApiProperty({
    enum: Object.values(MENU_CATEGORY_STATUS),
  })
  readonly status: MenuCategoryStatus;

  constructor(category: BranchMenuCategoryReadModel['category']) {
    this.nameFa = category.nameFa;
    this.nameEn = category.nameEn;
    this.descriptionFa = category.descriptionFa;
    this.descriptionEn = category.descriptionEn;
    this.imageId = category.imageId;
    this.status = category.status;
  }
}

export class GetBranchMenuCategoryByIdResponseDto {
  @ApiProperty({
    description: 'Branch Menu Category assignment identifier.',
  })
  readonly id: string;

  @ApiProperty()
  readonly organizationId: string;

  @ApiProperty()
  readonly branchId: string;

  @ApiProperty()
  readonly menuCategoryId: string;

  @ApiProperty({
    example: true,
  })
  readonly isVisible: boolean;

  @ApiProperty({
    example: 0,
    minimum: 0,
  })
  readonly displayOrder: number;

  @ApiProperty({
    type: BranchMenuCategoryCategoryResponseDto,
  })
  readonly category: BranchMenuCategoryCategoryResponseDto;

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

  constructor(readModel: BranchMenuCategoryReadModel) {
    this.id = readModel.id;
    this.organizationId = readModel.organizationId;
    this.branchId = readModel.branchId;
    this.menuCategoryId = readModel.menuCategoryId;
    this.isVisible = readModel.isVisible;
    this.displayOrder = readModel.displayOrder;

    this.category = new BranchMenuCategoryCategoryResponseDto(
      readModel.category,
    );

    this.createdAt = readModel.createdAt;
    this.updatedAt = readModel.updatedAt;
  }

  static from(
    readModel: BranchMenuCategoryReadModel,
  ): GetBranchMenuCategoryByIdResponseDto {
    return new GetBranchMenuCategoryByIdResponseDto(readModel);
  }
}
