import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { BranchMenuItemParamsDto } from '../branch-menu-item/branch-menu-item-params.dto.js';

export class BranchMenuItemCategoryIdParamsDto extends BranchMenuItemParamsDto {
  @ApiProperty({
    description: 'The Branch Menu Item Category assignment identifier.',
    example: '550e8400-e29b-41d4-a716-446655440003',
  })
  @IsUUID()
  branchMenuItemCategoryId!: string;
}
