import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class ChangeBranchMenuItemCategoryDisplayOrderDto {
  @ApiProperty({
    description:
      'New display order of the menu item within its assigned branch menu category.',
    example: 2,
    minimum: 0,
  })
  @IsInt()
  @Min(0)
  displayOrder!: number;
}
