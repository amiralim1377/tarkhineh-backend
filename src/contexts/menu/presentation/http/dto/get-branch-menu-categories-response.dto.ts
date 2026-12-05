import { ApiProperty } from '@nestjs/swagger';
import type { GetBranchMenuCategoriesResult } from '../../../application/queries/get-branch-menu-categories/get-branch-menu-categories.query.js';
import { GetBranchMenuCategoryByIdResponseDto } from './get-branch-menu-category-by-id-response.dto.js';

class GetBranchMenuCategoriesPaginationResponseDto {
  @ApiProperty({ example: 1 })
  readonly page: number;

  @ApiProperty({ example: 20 })
  readonly pageSize: number;

  @ApiProperty({ example: 45 })
  readonly totalItems: number;

  @ApiProperty({ example: 3 })
  readonly totalPages: number;

  @ApiProperty({ example: true })
  readonly hasNextPage: boolean;

  @ApiProperty({ example: false })
  readonly hasPreviousPage: boolean;

  constructor(pagination: GetBranchMenuCategoriesResult['pagination']) {
    this.page = pagination.page;
    this.pageSize = pagination.pageSize;
    this.totalItems = pagination.totalItems;
    this.totalPages = pagination.totalPages;
    this.hasNextPage = pagination.hasNextPage;
    this.hasPreviousPage = pagination.hasPreviousPage;
  }
}

export class GetBranchMenuCategoriesResponseDto {
  @ApiProperty({
    type: [GetBranchMenuCategoryByIdResponseDto],
  })
  readonly items: GetBranchMenuCategoryByIdResponseDto[];

  @ApiProperty({
    type: GetBranchMenuCategoriesPaginationResponseDto,
  })
  readonly pagination: GetBranchMenuCategoriesPaginationResponseDto;

  constructor(result: GetBranchMenuCategoriesResult) {
    this.items = result.items.map((item) =>
      GetBranchMenuCategoryByIdResponseDto.from(item),
    );

    this.pagination = new GetBranchMenuCategoriesPaginationResponseDto(
      result.pagination,
    );
  }

  static from(
    result: GetBranchMenuCategoriesResult,
  ): GetBranchMenuCategoriesResponseDto {
    return new GetBranchMenuCategoriesResponseDto(result);
  }
}
