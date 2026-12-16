import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  MEMBERSHIP_STATUS,
  type MembershipStatus,
} from '../../../domain/types/lifecycle-status.js';

export class GetOrganizationMembersQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter organization memberships by status.',
    enum: Object.values(MEMBERSHIP_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(MEMBERSHIP_STATUS))
  status?: MembershipStatus;

  @ApiPropertyOptional({
    description: 'Search by member email or display name.',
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
