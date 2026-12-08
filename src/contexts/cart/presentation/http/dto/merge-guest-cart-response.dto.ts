import { ApiProperty } from '@nestjs/swagger';
import type { MergeGuestCartResult } from '../../../application/commands/merge-guest-cart/merge-guest-cart.command.js';
import { CartResponseDto } from './cart-response.dto.js';

export class MergeGuestCartResponseDto {
  @ApiProperty({ enum: ['CLAIMED', 'MERGED'] })
  readonly outcome: 'CLAIMED' | 'MERGED';

  @ApiProperty({ type: CartResponseDto })
  readonly cart: CartResponseDto;

  constructor(result: MergeGuestCartResult) {
    this.outcome = result.outcome;
    this.cart = CartResponseDto.from(result.cart);
  }

  static from(result: MergeGuestCartResult): MergeGuestCartResponseDto {
    return new MergeGuestCartResponseDto(result);
  }
}
