import { ApiProperty } from '@nestjs/swagger';
import type { CreateBranchMenuItemCategoryResult } from '../../../../application/commands/create-branch-menu-item-category/create-branch-menu-item-category.command.js';

export class CreateBranchMenuItemCategoryResponseDto {
  @ApiProperty({
    description:
      'Identifier of the newly created Branch Menu Item Category assignment.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly branchMenuItemCategoryId: string;

  constructor(result: CreateBranchMenuItemCategoryResult) {
    this.branchMenuItemCategoryId = result.branchMenuItemCategoryId;
  }

  static from(
    result: CreateBranchMenuItemCategoryResult,
  ): CreateBranchMenuItemCategoryResponseDto {
    return new CreateBranchMenuItemCategoryResponseDto(result);
  }
}
