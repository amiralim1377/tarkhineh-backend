import { ApiProperty } from '@nestjs/swagger';
import type { CreateBranchMenuItemResult } from '../../../../application/commands/create-branch-menu-item/create-branch-menu-item.command.js';

export class CreateBranchMenuItemResponseDto {
  @ApiProperty({
    description: 'Identifier of the newly created Branch Menu Item assignment.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly branchMenuItemId: string;

  constructor(result: CreateBranchMenuItemResult) {
    this.branchMenuItemId = result.branchMenuItemId;
  }

  static from(
    result: CreateBranchMenuItemResult,
  ): CreateBranchMenuItemResponseDto {
    return new CreateBranchMenuItemResponseDto(result);
  }
}
