import { ApiProperty } from '@nestjs/swagger';
import type { PaginationMetadata } from '../../../application/pagination/contracts/pagination.contract.js';

export class PaginationResponseDto {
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

  constructor(pagination: PaginationMetadata) {
    this.page = pagination.page;
    this.pageSize = pagination.pageSize;
    this.totalItems = pagination.totalItems;
    this.totalPages = pagination.totalPages;
    this.hasNextPage = pagination.hasNextPage;
    this.hasPreviousPage = pagination.hasPreviousPage;
  }
}
