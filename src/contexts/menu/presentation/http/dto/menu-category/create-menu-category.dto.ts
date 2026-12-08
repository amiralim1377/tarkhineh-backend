import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateMenuCategoryDto {
  @ApiProperty({
    description: 'Menu category name in Persian.',
    example: 'غذاهای ایرانی',
  })
  @IsString()
  @IsNotEmpty()
  nameFa!: string;

  @ApiPropertyOptional({
    description: 'Menu category name in English.',
    example: 'Iranian Food',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  nameEn?: string | null;

  @ApiPropertyOptional({
    description: 'Menu category description in Persian.',
    example: 'انواع غذاهای اصیل ایرانی',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  descriptionFa?: string | null;

  @ApiPropertyOptional({
    description: 'Menu category description in English.',
    example: 'Traditional Iranian dishes',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  descriptionEn?: string | null;

  @ApiPropertyOptional({
    description: 'Identifier of the category image.',
    example: '550e8400-e29b-41d4-a716-446655440000',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  imageId?: string | null;
}
