import { ApiProperty } from '@nestjs/swagger';
import type { CreateBranchMenuCategoryResult } from '../../../../application/commands/create-branch-menu-category/create-branch-menu-category.command.js';

export class CreateBranchMenuCategoryResponseDto {
  @ApiProperty({
    description:
      'Identifier of the newly created Branch Menu Category assignment.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  branchMenuCategoryId!: string;

  static from(
    result: CreateBranchMenuCategoryResult,
  ): CreateBranchMenuCategoryResponseDto {
    const response = new CreateBranchMenuCategoryResponseDto();

    response.branchMenuCategoryId = result.branchMenuCategoryId;

    return response;
  }
}
