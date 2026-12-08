import { ApiProperty } from '@nestjs/swagger';
import type { CreateMenuCategoryResult } from '../../../../application/commands/create-menu-category/create-menu-category.command.js';

export class CreateMenuCategoryResponseDto {
  @ApiProperty({
    description: 'Identifier of the newly created Menu Category.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  menuCategoryId!: string;

  static from(result: CreateMenuCategoryResult): CreateMenuCategoryResponseDto {
    const response = new CreateMenuCategoryResponseDto();

    response.menuCategoryId = result.menuCategoryId;

    return response;
  }
}
