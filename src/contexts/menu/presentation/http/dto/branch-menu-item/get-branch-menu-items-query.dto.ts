import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

import { OffsetPaginationQueryDto } from '../../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';

import {
  BRANCH_MENU_ITEM_STATUS,
  type BranchMenuItemStatus,
} from '../../../../domain/types/branch-menu-item-status.js';

import {
  BRANCH_MENU_ITEM_AVAILABILITY,
  type BranchMenuItemAvailability,
} from '../../../../domain/types/branch-menu-item-availability.js';

export class GetBranchMenuItemsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by branch menu item status.',
    enum: Object.values(BRANCH_MENU_ITEM_STATUS),
    example: BRANCH_MENU_ITEM_STATUS.ACTIVE,
  })
  @IsOptional()
  @IsIn(Object.values(BRANCH_MENU_ITEM_STATUS))
  status?: BranchMenuItemStatus;

  @ApiPropertyOptional({
    description: 'Filter by branch menu item availability.',
    enum: Object.values(BRANCH_MENU_ITEM_AVAILABILITY),
    example: BRANCH_MENU_ITEM_AVAILABILITY.AVAILABLE,
  })
  @IsOptional()
  @IsIn(Object.values(BRANCH_MENU_ITEM_AVAILABILITY))
  availability?: BranchMenuItemAvailability;

  @ApiPropertyOptional({
    description: 'Search by Persian or English menu item name.',
    example: 'کباب',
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
