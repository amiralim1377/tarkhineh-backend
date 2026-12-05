import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsUUID, Min } from 'class-validator';

export class CreateBranchMenuCategoryDto {
  @ApiProperty({
    description: 'Identifier of the existing menu category to assign.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  menuCategoryId!: string;

  @ApiProperty({
    description: 'Display order of the category in the branch menu.',
    example: 0,
    minimum: 0,
  })
  @IsInt()
  @Min(0)
  displayOrder!: number;
}
