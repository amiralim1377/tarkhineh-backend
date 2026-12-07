import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { BranchMenuItemParamsDto } from './branch-menu-item-params.dto.js';

export class BranchMenuItemIdParamsDto extends BranchMenuItemParamsDto {
  @ApiProperty({
    description: 'The Branch Menu Item assignment identifier.',
    example: '550e8400-e29b-41d4-a716-446655440002',
  })
  @IsUUID()
  branchMenuItemId!: string;
}
