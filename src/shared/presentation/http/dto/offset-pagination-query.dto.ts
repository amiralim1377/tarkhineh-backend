import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { DEFAULT_OFFSET_PAGINATION_OPTIONS } from '../../../application/pagination/pagination.constants.js';

export class OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
    default: DEFAULT_OFFSET_PAGINATION_OPTIONS.defaultPage,
    description: '1-based page number.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  page?: number;

  @ApiPropertyOptional({
    type: Number,
    minimum: 1,
    maximum: DEFAULT_OFFSET_PAGINATION_OPTIONS.maxPageSize,
    default: DEFAULT_OFFSET_PAGINATION_OPTIONS.defaultPageSize,
    description: 'Number of items returned per page.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DEFAULT_OFFSET_PAGINATION_OPTIONS.maxPageSize)
  pageSize?: number;
}
