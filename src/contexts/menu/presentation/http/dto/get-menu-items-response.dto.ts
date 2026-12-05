import { ApiProperty } from '@nestjs/swagger';
import type { GetMenuItemsResult } from '../../../application/queries/get-menu-items/get-menu-items.query.js';
import { GetMenuItemByIdResponseDto } from './get-menu-item-by-id-response.dto.js';

class GetMenuItemsPaginationResponseDto {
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

  constructor(pagination: GetMenuItemsResult['pagination']) {
    this.page = pagination.page;
    this.pageSize = pagination.pageSize;
    this.totalItems = pagination.totalItems;
    this.totalPages = pagination.totalPages;
    this.hasNextPage = pagination.hasNextPage;
    this.hasPreviousPage = pagination.hasPreviousPage;
  }
}

export class GetMenuItemsResponseDto {
  @ApiProperty({
    type: [GetMenuItemByIdResponseDto],
  })
  readonly items: GetMenuItemByIdResponseDto[];

  @ApiProperty({
    type: GetMenuItemsPaginationResponseDto,
  })
  readonly pagination: GetMenuItemsPaginationResponseDto;

  constructor(result: GetMenuItemsResult) {
    this.items = result.items.map((item) =>
      GetMenuItemByIdResponseDto.from(item),
    );

    this.pagination = new GetMenuItemsPaginationResponseDto(result.pagination);
  }

  static from(result: GetMenuItemsResult): GetMenuItemsResponseDto {
    return new GetMenuItemsResponseDto(result);
  }
}
