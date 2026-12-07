import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ActivateMenuItemParamsDto {
  @ApiProperty({
    description: 'Organization unique identifier.',
    example: 'f19524df-8a26-4115-9731-e32a03ad83a5',
  })
  @IsUUID()
  organizationId!: string;

  @ApiProperty({
    description: 'Menu item unique identifier.',
    example: 'b1484bca-d09d-42bc-b36b-a4081aa4b0a1',
  })
  @IsUUID()
  menuItemId!: string;
}
