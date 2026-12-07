import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive, Max } from 'class-validator';

export class ChangeMenuItemBasePriceDto {
  @ApiProperty({
    description: 'New base price of the menu item in Toman.',
    example: 350000,
    minimum: 1,
    maximum: Number.MAX_SAFE_INTEGER,
  })
  @IsInt()
  @IsPositive()
  @Max(Number.MAX_SAFE_INTEGER)
  basePriceInToman!: number;
}
