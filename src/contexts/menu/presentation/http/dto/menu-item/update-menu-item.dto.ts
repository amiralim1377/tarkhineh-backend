import { ApiPropertyOptional } from '@nestjs/swagger';

import { IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator';

export class UpdateMenuItemDto {
  @ApiPropertyOptional({
    description: 'Menu item name in Persian.',
    example: 'چلوکباب سلطانی',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  nameFa?: string;

  @ApiPropertyOptional({
    description: 'Menu item name in English.',
    example: 'Sultani Kebab',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  nameEn?: string | null;

  @ApiPropertyOptional({
    description: 'Menu item description in Persian.',
    example: 'چلوکباب سلطانی با برنج ایرانی',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  descriptionFa?: string | null;

  @ApiPropertyOptional({
    description: 'Menu item description in English.',
    example: 'Sultani kebab served with Iranian rice.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  descriptionEn?: string | null;

  @ApiPropertyOptional({
    description: 'Identifier of the menu item image.',
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  imageId?: string | null;
}
