import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import type { CartReplacementStrategy } from '../../../application/commands/replace-cart/replace-cart.command.js';

export class ReplaceCartDto {
  @ApiProperty({
    description:
      'Resolution strategy when customer and guest carts belong to different branches.',
    enum: ['KEEP_CUSTOMER', 'USE_GUEST'],
    example: 'USE_GUEST',
  })
  @IsIn(['KEEP_CUSTOMER', 'USE_GUEST'])
  readonly strategy: CartReplacementStrategy;
}
