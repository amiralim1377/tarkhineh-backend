import { ApiProperty } from '@nestjs/swagger';
import type { GetMenuCategoriesResult } from '../../../application/queries/get-menu-categories/get-menu-categories.query.js';
import { GetMenuCategoryByIdResponseDto } from './get-menu-category-by-id-response.dto.js';

class GetMenuCategoriesPaginationResponseDto {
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

  constructor(pagination: GetMenuCategoriesResult['pagination']) {
    this.page = pagination.page;
    this.pageSize = pagination.pageSize;
    this.totalItems = pagination.totalItems;
    this.totalPages = pagination.totalPages;
    this.hasNextPage = pagination.hasNextPage;
    this.hasPreviousPage = pagination.hasPreviousPage;
  }
}

export class GetMenuCategoriesResponseDto {
  @ApiProperty({
    type: [GetMenuCategoryByIdResponseDto],
  })
  readonly items: GetMenuCategoryByIdResponseDto[];

  @ApiProperty({
    type: GetMenuCategoriesPaginationResponseDto,
  })
  readonly pagination: GetMenuCategoriesPaginationResponseDto;

  constructor(result: GetMenuCategoriesResult) {
    this.items = result.items.map((item) =>
      GetMenuCategoryByIdResponseDto.from(item),
    );

    this.pagination = new GetMenuCategoriesPaginationResponseDto(
      result.pagination,
    );
  }

  static from(result: GetMenuCategoriesResult): GetMenuCategoriesResponseDto {
    return new GetMenuCategoriesResponseDto(result);
  }
}
