import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class ChangeBranchMenuCategoryDisplayOrderDto {
  @ApiProperty({
    description: 'New display order of the category in the branch menu.',
    example: 2,
    minimum: 0,
  })
  @IsInt()
  @Min(0)
  displayOrder!: number;
}
