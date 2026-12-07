import { ApiProperty } from '@nestjs/swagger';
import type { PublicBranchMenuCategoryReadModel } from '../../../../application/queries/public-menu.read-model.js';
import type { GetPublicBranchMenuResult } from '../../../../application/queries/get-public-branch-menu/get-public-branch-menu.query.js';

export class PublicBranchMenuCategoryResponseDto {
  @ApiProperty({
    description: 'Branch menu category assignment identifier.',
  })
  readonly branchMenuCategoryId: string;

  @ApiProperty({
    description: 'Underlying menu category identifier.',
  })
  readonly menuCategoryId: string;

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
    example: 0,
    minimum: 0,
  })
  readonly displayOrder: number;

  constructor(readModel: PublicBranchMenuCategoryReadModel) {
    this.branchMenuCategoryId = readModel.branchMenuCategoryId;
    this.menuCategoryId = readModel.menuCategoryId;

    this.nameFa = readModel.nameFa;
    this.nameEn = readModel.nameEn;

    this.descriptionFa = readModel.descriptionFa;
    this.descriptionEn = readModel.descriptionEn;

    this.imageId = readModel.imageId;
    this.displayOrder = readModel.displayOrder;
  }

  static from(
    readModel: PublicBranchMenuCategoryReadModel,
  ): PublicBranchMenuCategoryResponseDto {
    return new PublicBranchMenuCategoryResponseDto(readModel);
  }
}

export class GetPublicBranchMenuResponseDto {
  @ApiProperty({
    description: 'Branch identifier.',
  })
  readonly branchId: string;

  @ApiProperty({
    type: [PublicBranchMenuCategoryResponseDto],
  })
  readonly categories: PublicBranchMenuCategoryResponseDto[];

  constructor(result: GetPublicBranchMenuResult) {
    this.branchId = result.branchId;

    this.categories = result.categories.map((category) =>
      PublicBranchMenuCategoryResponseDto.from(category),
    );
  }

  static from(
    result: GetPublicBranchMenuResult,
  ): GetPublicBranchMenuResponseDto {
    return new GetPublicBranchMenuResponseDto(result);
  }
}
