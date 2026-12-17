import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import { OptionalPrincipalResolver } from '../../../../identity-access/presentation/http/auth/resolvers/optional-principal.resolver.js';
import { IssuePriceQuoteCommand } from '../../../application/commands/issue-price-quote/issue-price-quote.command.js';
import { GetPriceQuoteByIdQuery } from '../../../application/queries/get-price-quote-by-id/get-price-quote-by-id.query.js';
import { PreviewPriceQuoteQuery } from '../../../application/queries/preview-price-quote/preview-price-quote.query.js';
import type { PriceQuoteContractView } from '../../../contracts/pricing-quote.contract.js';
import { PriceQuoteIdParamsDto } from '../dto/price-quote-id-params.dto.js';
import {
  CalculatePriceQuoteDto,
  IssuePriceQuoteDto,
} from '../dto/price-quote-request.dto.js';
import { PriceQuoteResponseDto } from '../dto/price-quote-response.dto.js';

@ApiTags('Pricing Quotes')
@Controller('pricing/quotes')
export class PriceQuotesController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly optionalPrincipalResolver: OptionalPrincipalResolver,
  ) {}

  @Auth(AuthType.None)
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Preview Price Quote',
    description:
      'Calculates an authoritative price quote and breakdown for branch menu items without persisting a quote snapshot.',
  })
  @ApiBody({ type: CalculatePriceQuoteDto })
  @ApiOkResponse({
    description: 'Price quote calculated successfully.',
    type: PriceQuoteResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The target branch or a requested offering was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'An offering belongs to a different branch.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'A pricing rule or offering orderability check failed.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async previewQuote(
    @Req() request: Request,
    @Body() body: CalculatePriceQuoteDto,
  ): Promise<PriceQuoteResponseDto> {
    const principal =
      await this.optionalPrincipalResolver.resolveOptionalPrincipal(request);
    const result: PriceQuoteContractView = await this.queryBus.execute(
      new PreviewPriceQuoteQuery({
        branchId: body.branchId,
        customerId: principal?.userId ?? null,
        purpose: body.purpose,
        fulfillmentType: body.fulfillmentType,
        allowNonOrderableItems: body.allowNonOrderableItems,
        couponCodes: body.couponCodes,
        items: body.items,
      }),
    );

    return PriceQuoteResponseDto.from(result);
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Issue Price Quote',
    description:
      'Recalculates authoritative prices for orderable offerings and persists an immutable price quote snapshot with atomic promotion/coupon usage reservations.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Optional idempotency key (1-128 visible ASCII chars) scoped to the authenticated user.',
  })
  @ApiBody({ type: IssuePriceQuoteDto })
  @ApiCreatedResponse({
    description: 'Price quote issued and persisted successfully.',
    type: PriceQuoteResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The target branch or a requested offering was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'An offering belongs to a different branch, or Idempotency-Key conflicts.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'Branch pricing policy is not configured, an offering is not orderable, or a pricing rule failed.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async issueQuote(
    @Req() request: Request,
    @Body() body: IssuePriceQuoteDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PriceQuoteResponseDto> {
    const idempotencyKey = this.extractIdempotencyKey(request);
    const result: PriceQuoteContractView = await this.commandBus.execute(
      new IssuePriceQuoteCommand({
        branchId: body.branchId,
        purpose: body.purpose,
        fulfillmentType: body.fulfillmentType,
        requestedByUserId: principal.userId,
        idempotencyKey,
        cartId: body.cartId,
        couponCodes: body.couponCodes,
        items: body.items,
      }),
    );

    return PriceQuoteResponseDto.from(result);
  }

  private extractIdempotencyKey(request: Request): string | null {
    const rawHeader = request.headers['idempotency-key'];
    if (rawHeader === undefined) {
      return null;
    }

    if (Array.isArray(rawHeader)) {
      throw new BadRequestException(
        'Multiple Idempotency-Key headers are not allowed.',
      );
    }

    const trimmed = rawHeader.trim();
    if (!/^[\x21-\x7E]{1,128}$/.test(trimmed)) {
      throw new BadRequestException(
        'Idempotency-Key header must be 1 to 128 visible non-whitespace ASCII characters.',
      );
    }

    return trimmed;
  }

  @Auth(AuthType.Bearer, AuthType.Cookie)
  @Get(':quoteId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get Price Quote by ID',
    description:
      'Retrieves a previously issued immutable price quote snapshot.',
  })
  @ApiParam({ name: 'quoteId', description: 'Price Quote identifier.' })
  @ApiOkResponse({
    description: 'Price quote retrieved successfully.',
    type: PriceQuoteResponseDto,
  })
  @ApiProblemBadRequestResponse({ description: 'Invalid quoteId parameter.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor is not authorized to view this quote.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Price quote was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getQuoteById(
    @Param() params: PriceQuoteIdParamsDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<PriceQuoteResponseDto> {
    const result: PriceQuoteContractView = await this.queryBus.execute(
      new GetPriceQuoteByIdQuery({
        quoteId: params.quoteId,
        actorUserId: principal.userId,
      }),
    );

    return PriceQuoteResponseDto.from(result);
  }
}
