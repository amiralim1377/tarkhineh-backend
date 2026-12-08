import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class AddCartItemDto {
  @ApiProperty({
    description: 'Branch menu item offering identifier.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsNotEmpty()
  readonly branchMenuItemId: string;

  @ApiProperty({
    description: 'Quantity to add to the cart.',
    example: 1,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  readonly quantity: number;

  @ApiPropertyOptional({
    description:
      'Optional branch identifier to cross-check against the offering.',
    example: '550e8400-e29b-41d4-a716-446655440001',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  readonly branchId?: string;
}
