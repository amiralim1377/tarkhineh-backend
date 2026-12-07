import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive } from 'class-validator';

export class ChangeBranchMenuItemPriceOverrideDto {
  @ApiProperty({
    description: 'New branch-specific price override in Toman.',
    example: 450000,
    minimum: 1,
  })
  @IsInt()
  @IsPositive()
  priceOverrideInToman!: number;
}
