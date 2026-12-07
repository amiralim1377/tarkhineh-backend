import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class DeactivateMenuCategoryParamsDto {
  @ApiProperty({
    description: 'Organization unique identifier.',
    example: 'f19524df-8a26-4115-9731-e32a03ad83a5',
  })
  @IsUUID()
  organizationId!: string;

  @ApiProperty({
    description: 'Menu category unique identifier.',
    example: '304c9de8-c912-4879-ba7f-10c2bf6c5cac',
  })
  @IsUUID()
  menuCategoryId!: string;
}
