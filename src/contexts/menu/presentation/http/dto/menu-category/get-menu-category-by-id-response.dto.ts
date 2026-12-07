import { ApiProperty } from '@nestjs/swagger';
import type { MenuCategoryReadModel } from '../../../../application/queries/menu-category.read-model.js';
import {
  MENU_CATEGORY_STATUS,
  type MenuCategoryStatus,
} from '../../../../domain/types/menu-category-status.js';

export class GetMenuCategoryByIdResponseDto {
  @ApiProperty({
    description: 'Menu category unique identifier.',
    example: '304c9de8-c912-4879-ba7f-10c2bf6c5cac',
  })
  readonly id!: string;

  @ApiProperty({
    description: 'Organization unique identifier.',
    example: 'f19524df-8a26-4115-9731-e32a03ad83a5',
  })
  readonly organizationId!: string;

  @ApiProperty({
    description:
      'Owning branch identifier. Null for organization-owned categories.',
    example: null,
    nullable: true,
  })
  readonly ownerBranchId!: string | null;

  @ApiProperty({
    description: 'Menu category name in Persian.',
    example: 'غذاهای ایرانی',
  })
  readonly nameFa!: string;

  @ApiProperty({
    description: 'Menu category name in English.',
    example: 'Iranian Food',
    nullable: true,
  })
  readonly nameEn!: string | null;

  @ApiProperty({
    description: 'Menu category description in Persian.',
    example: 'انواع غذاهای اصیل ایرانی',
    nullable: true,
  })
  readonly descriptionFa!: string | null;

  @ApiProperty({
    description: 'Menu category description in English.',
    example: 'Traditional Iranian dishes',
    nullable: true,
  })
  readonly descriptionEn!: string | null;

  @ApiProperty({
    description: 'Category image identifier.',
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  readonly imageId!: string | null;

  @ApiProperty({
    description: 'Menu category status.',
    enum: Object.values(MENU_CATEGORY_STATUS),
    example: MENU_CATEGORY_STATUS.ACTIVE,
  })
  readonly status!: MenuCategoryStatus;

  @ApiProperty({
    description: 'Category creation timestamp.',
    type: String,
    format: 'date-time',
  })
  readonly createdAt!: Date;

  @ApiProperty({
    description: 'Category last update timestamp.',
    type: String,
    format: 'date-time',
  })
  readonly updatedAt!: Date;

  constructor(model: MenuCategoryReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.ownerBranchId = model.ownerBranchId;
    this.nameFa = model.nameFa;
    this.nameEn = model.nameEn;
    this.descriptionFa = model.descriptionFa;
    this.descriptionEn = model.descriptionEn;
    this.imageId = model.imageId;
    this.status = model.status;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(model: MenuCategoryReadModel): GetMenuCategoryByIdResponseDto {
    return new GetMenuCategoryByIdResponseDto(model);
  }
}
