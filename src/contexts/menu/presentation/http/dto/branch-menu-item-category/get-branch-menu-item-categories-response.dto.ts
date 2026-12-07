import { ApiProperty } from '@nestjs/swagger';
import type { GetBranchMenuItemCategoriesResult } from '../../../../application/queries/get-branch-menu-item-categories/get-branch-menu-item-categories.query.js';
import { BranchMenuItemCategoryReadResponseDto } from './branch-menu-item-category-read-response.dto.js';
import { PaginationResponseDto } from '../../../../../../shared/presentation/http/dto/pagination-response.dto.js';

export class GetBranchMenuItemCategoriesResponseDto {
  @ApiProperty({
    type: [BranchMenuItemCategoryReadResponseDto],
  })
  readonly items: BranchMenuItemCategoryReadResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  constructor(result: GetBranchMenuItemCategoriesResult) {
    this.items = result.items.map((item) =>
      BranchMenuItemCategoryReadResponseDto.from(item),
    );

    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: GetBranchMenuItemCategoriesResult,
  ): GetBranchMenuItemCategoriesResponseDto {
    return new GetBranchMenuItemCategoriesResponseDto(result);
  }
}
