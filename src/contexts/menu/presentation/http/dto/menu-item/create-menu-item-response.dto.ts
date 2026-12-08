import { ApiProperty } from '@nestjs/swagger';
import type { CreateMenuItemResult } from '../../../../application/commands/create-menu-item/create-menu-item.command.js';

export class CreateMenuItemResponseDto {
  @ApiProperty({
    description: 'Identifier of the newly created Menu Item.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly menuItemId: string;

  constructor(result: CreateMenuItemResult) {
    this.menuItemId = result.menuItemId;
  }

  static from(result: CreateMenuItemResult): CreateMenuItemResponseDto {
    return new CreateMenuItemResponseDto(result);
  }
}
