import { ApiProperty } from '@nestjs/swagger';
import type { GetMenuItemsResult } from '../../../../application/queries/get-menu-items/get-menu-items.query.js';
import { GetMenuItemByIdResponseDto } from './get-menu-item-by-id-response.dto.js';
import { PaginationResponseDto } from '../../../../../../shared/presentation/http/dto/pagination-response.dto.js';

export class GetMenuItemsResponseDto {
  @ApiProperty({
    type: [GetMenuItemByIdResponseDto],
  })
  readonly items: GetMenuItemByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  constructor(result: GetMenuItemsResult) {
    this.items = result.items.map((item) =>
      GetMenuItemByIdResponseDto.from(item),
    );

    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(result: GetMenuItemsResult): GetMenuItemsResponseDto {
    return new GetMenuItemsResponseDto(result);
  }
}
