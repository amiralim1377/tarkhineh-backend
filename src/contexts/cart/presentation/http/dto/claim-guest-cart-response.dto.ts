import { ApiProperty } from '@nestjs/swagger';
import type { ClaimGuestCartResult } from '../../../application/commands/claim-guest-cart/claim-guest-cart.command.js';
import { CartResponseDto } from './cart-response.dto.js';
import type { GuestCartTransferOutcome } from '../../../application/types/guest-cart-transfer-outcome.type.js';

export class ClaimGuestCartResponseDto {
  @ApiProperty({ enum: ['CLAIMED', 'MERGED', 'NO_GUEST_CART'] })
  readonly outcome: GuestCartTransferOutcome;

  @ApiProperty({ type: CartResponseDto })
  readonly cart: CartResponseDto;

  constructor(result: ClaimGuestCartResult) {
    this.outcome = result.outcome;
    this.cart = CartResponseDto.from(result.cart);
  }

  static from(result: ClaimGuestCartResult): ClaimGuestCartResponseDto {
    return new ClaimGuestCartResponseDto(result);
  }
}
