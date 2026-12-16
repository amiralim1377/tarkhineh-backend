import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  ORGANIZATION_STATUS,
  type OrganizationStatus,
} from '../../../domain/types/lifecycle-status.js';

export class GetMyOrganizationsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter organizations by status.',
    enum: Object.values(ORGANIZATION_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(ORGANIZATION_STATUS))
  status?: OrganizationStatus;

  @ApiPropertyOptional({
    description: 'Search in organization name and slug.',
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
