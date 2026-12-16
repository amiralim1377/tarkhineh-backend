import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import {
  AddCartItemCommand,
  type AddCartItemResult,
} from '../../../application/commands/add-cart-item/add-cart-item.command.js';
import { ChangeCartItemQuantityCommand } from '../../../application/commands/change-cart-item-quantity/change-cart-item-quantity.command.js';
import {
  ClaimGuestCartCommand,
  type ClaimGuestCartResult,
} from '../../../application/commands/claim-guest-cart/claim-guest-cart.command.js';
import { ClearCartCommand } from '../../../application/commands/clear-cart/clear-cart.command.js';
import {
  MergeGuestCartCommand,
  type MergeGuestCartResult,
} from '../../../application/commands/merge-guest-cart/merge-guest-cart.command.js';
import { RemoveCartItemCommand } from '../../../application/commands/remove-cart-item/remove-cart-item.command.js';
import {
  ReplaceCartCommand,
  type ReplaceCartResult,
} from '../../../application/commands/replace-cart/replace-cart.command.js';
import { GetActiveCartQuery } from '../../../application/queries/get-active-cart/get-active-cart.query.js';
import { CartActorResolver } from '../auth/cart-actor.resolver.js';
import { AddCartItemDto } from '../dto/add-cart-item.dto.js';
import { CartItemIdParamsDto } from '../dto/cart-item-id-params.dto.js';
import { CartResponseDto } from '../dto/cart-response.dto.js';
import { ChangeCartItemQuantityDto } from '../dto/change-cart-item-quantity.dto.js';
import { ClaimGuestCartResponseDto } from '../dto/claim-guest-cart-response.dto.js';
import { MergeGuestCartResponseDto } from '../dto/merge-guest-cart-response.dto.js';
import { ReplaceCartResponseDto } from '../dto/replace-cart-response.dto.js';
import { ReplaceCartDto } from '../dto/replace-cart.dto.js';
import type { CartReadModel } from '../../../application/read-models/cart.read-model.js';

@ApiTags('Cart')
@Controller('cart')
export class CartController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly actorResolver: CartActorResolver,
  ) {}

  @Auth(AuthType.None)
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Active Cart',
    description:
      'Retrieves the active cart for the authenticated customer or the current guest session.',
  })
  @ApiOkResponse({
    description: 'Active cart retrieved successfully.',
    type: CartResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication credentials or guest session are invalid.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getActiveCart(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CartResponseDto> {
    this.setNoStoreHeaders(response);

    const actor = await this.actorResolver.resolveActor(request, {
      requireCsrfOnGuestWrite: false,
    });

    const result: CartReadModel = await this.queryBus.execute(
      new GetActiveCartQuery({ actor }),
    );

    return CartResponseDto.from(result);
  }

  @Auth(AuthType.None)
  @Post('items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Add Item to Cart',
    description:
      'Validates the branch menu offering and adds it to the active customer or guest cart, enforcing the single-branch cart invariant.',
  })
  @ApiBody({ type: AddCartItemDto })
  @ApiOkResponse({
    description: 'Item added to cart successfully.',
    type: CartResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication credentials or guest session are invalid.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested branch menu item was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The item belongs to a different branch than the active cart or encountered a concurrency conflict.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'The item is inactive, unavailable, or violates a cart business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async addItem(
    @Req() request: Request,
    @Body() body: AddCartItemDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CartResponseDto> {
    this.setNoStoreHeaders(response);

    const actor = await this.actorResolver.resolveActor(request, {
      requireCsrfOnGuestWrite: true,
    });

    const result: AddCartItemResult = await this.commandBus.execute(
      new AddCartItemCommand({
        actor,
        branchMenuItemId: body.branchMenuItemId,
        quantity: body.quantity,
        ...(body.branchId === undefined ? {} : { branchId: body.branchId }),
      }),
    );

    if (result.issuedGuestSession) {
      this.actorResolver.setGuestSessionCookies(
        response,
        result.issuedGuestSession,
      );
    }

    return CartResponseDto.from(result.cart);
  }

  @Auth(AuthType.None)
  @Patch('items/:cartItemId/quantity')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change Cart Item Quantity',
    description: 'Updates the quantity of an existing item in the active cart.',
  })
  @ApiParam({
    name: 'cartItemId',
    description: 'Cart item identifier.',
  })
  @ApiBody({ type: ChangeCartItemQuantityDto })
  @ApiOkResponse({
    description: 'Cart item quantity updated successfully.',
    type: CartResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request parameters or body are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication credentials or guest session are invalid.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The cart or cart item was not found.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The requested quantity change violates a business rule.',
  })
  async changeItemQuantity(
    @Req() request: Request,
    @Param() params: CartItemIdParamsDto,
    @Body() body: ChangeCartItemQuantityDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CartResponseDto> {
    this.setNoStoreHeaders(response);

    const actor = await this.actorResolver.resolveActor(request, {
      requireCsrfOnGuestWrite: true,
    });

    const result: CartReadModel = await this.commandBus.execute(
      new ChangeCartItemQuantityCommand({
        actor,
        cartItemId: params.cartItemId,
        quantity: body.quantity,
      }),
    );

    return CartResponseDto.from(result);
  }

  @Auth(AuthType.None)
  @Delete('items/:cartItemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Remove Item from Cart',
    description:
      'Removes an item from the active cart and clears branchId if the cart becomes empty.',
  })
  @ApiParam({
    name: 'cartItemId',
    description: 'Cart item identifier.',
  })
  @ApiOkResponse({
    description: 'Cart item removed successfully.',
    type: CartResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication credentials or guest session are invalid.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The cart or cart item was not found.',
  })
  async removeItem(
    @Req() request: Request,
    @Param() params: CartItemIdParamsDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CartResponseDto> {
    this.setNoStoreHeaders(response);

    const actor = await this.actorResolver.resolveActor(request, {
      requireCsrfOnGuestWrite: true,
    });

    const result: CartReadModel = await this.commandBus.execute(
      new RemoveCartItemCommand({
        actor,
        cartItemId: params.cartItemId,
      }),
    );

    return CartResponseDto.from(result);
  }

  @Auth(AuthType.None)
  @Delete('items')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Clear Cart',
    description:
      'Removes all items from the active cart and resets its branch assignment.',
  })
  @ApiOkResponse({
    description: 'Cart cleared successfully.',
    type: CartResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication credentials or guest session are invalid.',
  })
  async clearCart(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CartResponseDto> {
    this.setNoStoreHeaders(response);

    const actor = await this.actorResolver.resolveActor(request, {
      requireCsrfOnGuestWrite: true,
    });

    const result: CartReadModel = await this.commandBus.execute(
      new ClearCartCommand({ actor }),
    );

    return CartResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('claim')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Claim Guest Cart After Login',
    description:
      'Claims the current guest cart for the authenticated customer, merges same-branch carts, or returns a conflict requiring explicit branch resolution when branches differ.',
  })
  @ApiOkResponse({
    description: 'Guest cart claimed or merged successfully.',
    type: ClaimGuestCartResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Customer authentication or guest session is invalid.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Customer and guest carts belong to different branches and require explicit choice via /cart/replace.',
  })
  async claimGuestCart(
    @Req() request: Request,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ClaimGuestCartResponseDto> {
    this.setNoStoreHeaders(response);

    const guestSession =
      await this.actorResolver.resolveOptionalGuestSession(request);

    const result: ClaimGuestCartResult = await this.commandBus.execute(
      new ClaimGuestCartCommand({
        customerId: principal.userId,
        guestId: guestSession?.guestId ?? null,
        guestSessionId: guestSession?.id ?? null,
      }),
    );

    if (guestSession) {
      this.actorResolver.clearGuestSessionCookies(response);
    }

    return ClaimGuestCartResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('merge')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Merge Guest Cart into Customer Cart',
    description:
      'Merges a same-branch guest cart into the authenticated customer cart (or claims it when the customer has no active cart).',
  })
  @ApiOkResponse({
    description: 'Guest cart merged successfully.',
    type: MergeGuestCartResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Customer authentication or guest session is invalid.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'No active guest cart was found for the current session.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Customer and guest carts belong to different branches and require explicit choice via /cart/replace.',
  })
  async mergeGuestCart(
    @Req() request: Request,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<MergeGuestCartResponseDto> {
    this.setNoStoreHeaders(response);

    const guestSession =
      await this.actorResolver.resolveOptionalGuestSession(request);

    const result: MergeGuestCartResult = await this.commandBus.execute(
      new MergeGuestCartCommand({
        customerId: principal.userId,
        guestId: guestSession?.guestId ?? null,
        guestSessionId: guestSession?.id ?? null,
      }),
    );

    if (guestSession) {
      this.actorResolver.clearGuestSessionCookies(response);
    }

    return MergeGuestCartResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post('replace')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Resolve Branch Conflict Between Customer and Guest Carts',
    description:
      'Explicitly keeps the customer cart (marking the guest cart REPLACED) or replaces the customer cart with the guest cart (marking the previous customer cart REPLACED).',
  })
  @ApiBody({ type: ReplaceCartDto })
  @ApiOkResponse({
    description: 'Cart replacement resolved successfully.',
    type: ReplaceCartResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Customer authentication or guest session is invalid.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The required guest or customer cart was not found.',
  })
  async replaceCart(
    @Req() request: Request,
    @Body() body: ReplaceCartDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReplaceCartResponseDto> {
    this.setNoStoreHeaders(response);

    const guestSession =
      await this.actorResolver.resolveOptionalGuestSession(request);

    const result: ReplaceCartResult = await this.commandBus.execute(
      new ReplaceCartCommand({
        customerId: principal.userId,
        guestId: guestSession?.guestId ?? null,
        guestSessionId: guestSession?.id ?? null,
        strategy: body.strategy,
      }),
    );

    if (guestSession) {
      this.actorResolver.clearGuestSessionCookies(response);
    }

    return ReplaceCartResponseDto.from(result);
  }

  private setNoStoreHeaders(response: Response): void {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Pragma', 'no-cache');
  }
}
