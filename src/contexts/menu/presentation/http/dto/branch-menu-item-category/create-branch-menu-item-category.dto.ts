import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsUUID, Min } from 'class-validator';

export class CreateBranchMenuItemCategoryDto {
  @ApiProperty({
    description:
      'Identifier of the existing branch menu item to assign to the branch menu category.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  branchMenuItemId!: string;

  @ApiProperty({
    description:
      'Identifier of the existing branch menu category to assign the menu item to.',
    example: '650e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  branchMenuCategoryId!: string;

  @ApiProperty({
    description:
      'Display order of the menu item within the assigned branch menu category.',
    example: 0,
    minimum: 0,
  })
  @IsInt()
  @Min(0)
  displayOrder!: number;
}
