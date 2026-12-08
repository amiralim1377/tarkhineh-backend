import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive, Max } from 'class-validator';

export class ChangeBranchMenuItemPriceOverrideDto {
  @ApiProperty({
    description: 'New branch-specific price override in Toman.',
    example: 450000,
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  @IsInt()
  @IsPositive()
  @Max(Number.MAX_SAFE_INTEGER)
  priceOverrideInToman!: number;
}
