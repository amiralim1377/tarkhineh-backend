import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  MENU_CATEGORY_STATUS,
  type MenuCategoryStatus,
} from '../../../../domain/types/menu-category-status.js';

export class GetBranchMenuCategoriesQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter branch menu categories by visibility.',
    type: Boolean,
    example: true,
  })
  @Transform(({ value }) => {
    if (value === 'true') {
      return true;
    }

    if (value === 'false') {
      return false;
    }

    return value;
  })
  @IsOptional()
  @IsBoolean()
  isVisible?: boolean;

  @ApiPropertyOptional({
    description: 'Filter by the underlying menu category status.',
    enum: Object.values(MENU_CATEGORY_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(MENU_CATEGORY_STATUS))
  categoryStatus?: MenuCategoryStatus;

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
