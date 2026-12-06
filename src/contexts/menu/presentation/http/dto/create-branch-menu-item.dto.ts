import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsPositive, IsUUID } from 'class-validator';

export class CreateBranchMenuItemDto {
  @ApiProperty({
    description:
      'Identifier of the existing menu item to assign to the branch.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  menuItemId!: string;

  @ApiPropertyOptional({
    description:
      'Price override for this menu item in the branch, in Toman. If omitted or null, the base menu item price will be used.',
    example: 450000,
    minimum: 1,
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @IsPositive()
  priceOverrideInToman?: number | null;
}
