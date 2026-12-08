import { ApiProperty } from '@nestjs/swagger';
import type { GetBranchMenuCategoriesResult } from '../../../../application/queries/get-branch-menu-categories/get-branch-menu-categories.query.js';
import { GetBranchMenuCategoryByIdResponseDto } from './get-branch-menu-category-by-id-response.dto.js';
import { PaginationResponseDto } from '../../../../../../shared/presentation/http/dto/pagination-response.dto.js';

export class GetBranchMenuCategoriesResponseDto {
  @ApiProperty({
    type: [GetBranchMenuCategoryByIdResponseDto],
  })
  readonly items: GetBranchMenuCategoryByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  constructor(result: GetBranchMenuCategoriesResult) {
    this.items = result.items.map((item) =>
      GetBranchMenuCategoryByIdResponseDto.from(item),
    );

    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: GetBranchMenuCategoriesResult,
  ): GetBranchMenuCategoriesResponseDto {
    return new GetBranchMenuCategoriesResponseDto(result);
  }
}
