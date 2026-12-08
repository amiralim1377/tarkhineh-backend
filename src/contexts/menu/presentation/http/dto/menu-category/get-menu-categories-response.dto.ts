import { ApiProperty } from '@nestjs/swagger';
import type { GetMenuCategoriesResult } from '../../../../application/queries/get-menu-categories/get-menu-categories.query.js';
import { GetMenuCategoryByIdResponseDto } from './get-menu-category-by-id-response.dto.js';
import { PaginationResponseDto } from '../../../../../../shared/presentation/http/dto/pagination-response.dto.js';

export class GetMenuCategoriesResponseDto {
  @ApiProperty({
    type: [GetMenuCategoryByIdResponseDto],
  })
  readonly items: GetMenuCategoryByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  constructor(result: GetMenuCategoriesResult) {
    this.items = result.items.map((item) =>
      GetMenuCategoryByIdResponseDto.from(item),
    );

    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(result: GetMenuCategoriesResult): GetMenuCategoriesResponseDto {
    return new GetMenuCategoriesResponseDto(result);
  }
}
