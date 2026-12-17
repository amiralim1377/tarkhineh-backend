import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsISO8601,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  CAMPAIGN_STATUS,
  type CampaignStatus,
} from '../../../domain/types/campaign-status.type.js';
import {
  EXECUTION_SCOPE_TYPE,
  type ExecutionScopeType,
} from '../../../domain/types/execution-scope-type.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../../../domain/types/owner-type.type.js';

export class CreateOrganizationCampaignDto {
  @ApiProperty({ maxLength: 150, example: 'Summer Pizza Festival' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiProperty({
    enum: Object.values(EXECUTION_SCOPE_TYPE),
    example: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
  })
  @IsIn(Object.values(EXECUTION_SCOPE_TYPE))
  scopeType!: ExecutionScopeType;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selectedBranchIds?: string[];

  @ApiProperty({ example: '2026-07-01T00:00:00.000Z' })
  @IsISO8601()
  startsAt!: string;

  @ApiProperty({ example: '2026-08-01T00:00:00.000Z' })
  @IsISO8601()
  endsAt!: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'ENABLED'], default: 'DRAFT' })
  @IsOptional()
  @IsIn(['DRAFT', 'ENABLED'])
  status?: 'DRAFT' | 'ENABLED';
}

export class CreateBranchCampaignDto {
  @ApiProperty({ maxLength: 150, example: 'Weekend Branch Special' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiProperty({ example: '2026-07-01T00:00:00.000Z' })
  @IsISO8601()
  startsAt!: string;

  @ApiProperty({ example: '2026-08-01T00:00:00.000Z' })
  @IsISO8601()
  endsAt!: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'ENABLED'], default: 'DRAFT' })
  @IsOptional()
  @IsIn(['DRAFT', 'ENABLED'])
  status?: 'DRAFT' | 'ENABLED';
}

export class UpdateCampaignDto {
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ enum: Object.values(EXECUTION_SCOPE_TYPE) })
  @IsOptional()
  @IsIn(Object.values(EXECUTION_SCOPE_TYPE))
  scopeType?: ExecutionScopeType;

  @ApiPropertyOptional({ type: [String], format: 'uuid' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selectedBranchIds?: string[];

  @ApiPropertyOptional({ example: '2026-07-01T00:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2026-08-01T00:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  endsAt?: string;
}

export class UpdateBranchCampaignDto {
  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @ApiPropertyOptional({ maxLength: 1000, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({ example: '2026-07-01T00:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional({ example: '2026-08-01T00:00:00.000Z' })
  @IsOptional()
  @IsISO8601()
  endsAt?: string;
}

export class ListCampaignsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(PROMOTION_OWNER_TYPE) })
  @IsOptional()
  @IsIn(Object.values(PROMOTION_OWNER_TYPE))
  ownerType?: PromotionOwnerType;

  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Branch UUID or the literal "null" for org-owned campaigns.',
  })
  @Transform(({ value }) => {
    if (typeof value !== 'string') {
      return value;
    }
    return value.toLowerCase() === 'null' ? null : value;
  })
  @IsOptional()
  @IsUUID()
  ownerBranchId?: string | null;

  @ApiPropertyOptional({ enum: Object.values(CAMPAIGN_STATUS) })
  @IsOptional()
  @IsIn(Object.values(CAMPAIGN_STATUS))
  status?: CampaignStatus;

  @ApiPropertyOptional({ maxLength: 150 })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}

export class ListBranchCampaignsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: Object.values(CAMPAIGN_STATUS) })
  @IsOptional()
  @IsIn(Object.values(CAMPAIGN_STATUS))
  status?: CampaignStatus;

  @ApiPropertyOptional({ maxLength: 150 })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(150)
  search?: string;
}
