import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  MENU_ITEM_STATUS,
  type MenuItemStatus,
} from '../../../../domain/types/menu-item-status.js';

export class GetMenuItemsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description:
      'Filter menu items by branch ID. Use the literal "null" for organization-owned menu items.',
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
    description: 'Filter menu items by their status.',
    enum: Object.values(MENU_ITEM_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(MENU_ITEM_STATUS))
  status?: MenuItemStatus;

  @ApiPropertyOptional({
    description: 'Search in Persian and English menu item names.',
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
