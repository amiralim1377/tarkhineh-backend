import { ApiProperty } from '@nestjs/swagger';
import type {
  ReplaceCartOutcome,
  ReplaceCartResult,
} from '../../../application/commands/replace-cart/replace-cart.command.js';
import { CartResponseDto } from './cart-response.dto.js';

export class ReplaceCartResponseDto {
  @ApiProperty({ enum: ['KEPT_CUSTOMER', 'REPLACED_WITH_GUEST'] })
  readonly outcome: ReplaceCartOutcome;

  @ApiProperty({ type: CartResponseDto })
  readonly cart: CartResponseDto;

  constructor(result: ReplaceCartResult) {
    this.outcome = result.outcome;
    this.cart = CartResponseDto.from(result.cart);
  }

  static from(result: ReplaceCartResult): ReplaceCartResponseDto {
    return new ReplaceCartResponseDto(result);
  }
}
