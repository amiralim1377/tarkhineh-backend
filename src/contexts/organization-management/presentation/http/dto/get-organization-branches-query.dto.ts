import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  BRANCH_STATUS,
  type BranchStatus,
} from '../../../domain/types/lifecycle-status.js';

export class GetOrganizationBranchesQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter branches by status.',
    enum: Object.values(BRANCH_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(BRANCH_STATUS))
  status?: BranchStatus;

  @ApiPropertyOptional({
    description: 'Search in branch Persian/English names, city, and slug.',
    maxLength: 100,
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
