import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator';

export class UpdateMenuCategoryDto {
  @ApiPropertyOptional({
    description: 'Menu category name in Persian.',
    example: 'غذاهای ویژه ایرانی',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  nameFa?: string;

  @ApiPropertyOptional({
    description: 'Menu category name in English.',
    example: 'Special Iranian Food',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  nameEn?: string | null;

  @ApiPropertyOptional({
    description: 'Menu category description in Persian.',
    example: 'انواع غذاهای ویژه ایرانی',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  descriptionFa?: string | null;

  @ApiPropertyOptional({
    description: 'Menu category description in English.',
    example: 'Special Iranian dishes',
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
