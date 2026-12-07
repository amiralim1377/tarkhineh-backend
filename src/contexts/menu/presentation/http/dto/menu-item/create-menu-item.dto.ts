import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';

export class CreateMenuItemDto {
  @ApiProperty({
    description: 'Menu item name in Persian.',
    example: 'چلوکباب کوبیده',
  })
  @IsString()
  @IsNotEmpty()
  nameFa!: string;

  @ApiPropertyOptional({
    description: 'Menu item name in English.',
    example: 'Koobideh Kebab with Rice',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  nameEn?: string | null;

  @ApiPropertyOptional({
    description: 'Menu item description in Persian.',
    example: 'چلوکباب کوبیده با برنج ایرانی',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  descriptionFa?: string | null;

  @ApiPropertyOptional({
    description: 'Menu item description in English.',
    example: 'Iranian grilled ground beef kebab served with rice.',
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

  @ApiProperty({
    description: 'Base price of the menu item in Toman.',
    example: 300000,
    minimum: 1,
  })
  @IsInt()
  @IsPositive()
  basePriceInToman!: number;
}
