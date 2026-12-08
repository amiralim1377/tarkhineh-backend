import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { OffsetPaginationQueryDto } from '../../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  MENU_CATEGORY_STATUS,
  type MenuCategoryStatus,
} from '../../../../domain/types/menu-category-status.js';

export class GetMenuCategoriesQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Filter categories by branch ID. Use the literal "null" for organization-owned categories.',
    format: 'uuid',
    nullable: true,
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

  @ApiPropertyOptional({
    description: 'Filter categories by their status.',
    enum: Object.values(MENU_CATEGORY_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(MENU_CATEGORY_STATUS))
  status?: MenuCategoryStatus;

  @ApiPropertyOptional({
    description: 'Search in Persian and English category names.',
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
