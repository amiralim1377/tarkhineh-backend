import { ApiProperty } from '@nestjs/swagger';
import type { GetBranchMenuItemsResult } from '../../../../application/queries/get-branch-menu-items/get-branch-menu-items.query.js';
import { BranchMenuItemReadResponseDto } from './branch-menu-item-read-response.dto.js';
import { PaginationResponseDto } from '../../../../../../shared/presentation/http/dto/pagination-response.dto.js';

export class GetBranchMenuItemsResponseDto {
  @ApiProperty({
    type: [BranchMenuItemReadResponseDto],
  })
  readonly items: BranchMenuItemReadResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  constructor(result: GetBranchMenuItemsResult) {
    this.items = result.items.map((item) =>
      BranchMenuItemReadResponseDto.from(item),
    );

    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(result: GetBranchMenuItemsResult): GetBranchMenuItemsResponseDto {
    return new GetBranchMenuItemsResponseDto(result);
  }
}
