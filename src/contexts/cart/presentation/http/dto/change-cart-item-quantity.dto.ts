import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class ChangeCartItemQuantityDto {
  @ApiProperty({
    description: 'New absolute quantity for the cart item.',
    example: 3,
    minimum: 1,
  })
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  readonly quantity: number;
}
