import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';

import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { CancelOrderByCustomerCommand } from '../../../application/commands/cancel-order-by-customer/cancel-order-by-customer.command.js';
import { PlaceOrderFromCartCommand } from '../../../application/commands/place-order-from-cart/place-order-from-cart.command.js';
import { GetCustomerOrderByIdQuery } from '../../../application/queries/get-customer-order-by-id/get-customer-order-by-id.query.js';
import { ListCustomerOrdersQuery } from '../../../application/queries/list-customer-orders/list-customer-orders.query.js';
import type {
  OrderDetailReadModel,
  OrderSummaryReadModel,
} from '../../../application/read-models/order.read-model.js';
import { OrderIdParamsDto } from '../dto/order-params.dto.js';
import {
  CancelOrderRequestDto,
  ListCustomerOrdersQueryDto,
  PlaceOrderRequestDto,
} from '../dto/order-request.dto.js';
import {
  OrderDetailResponseDto,
  PaginatedOrderSummaryResponseDto,
} from '../dto/order-response.dto.js';

@ApiTags('Orders')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('orders')
export class CustomerOrdersController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Optional idempotency key (1-128 visible non-whitespace ASCII chars) scoped to the customer.',
  })
  @ApiOperation({
    summary: 'Place an order from cart',
    description:
      'Checks out the customer cart against Menu availability, Pricing quotes, and Promotion reservations in a single transactional workflow.',
  })
  @ApiCreatedResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid request payload.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Customer account inactive or cart belongs to another user.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Cart or branch was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Cart already converted/inactive, idempotency conflict, concurrency conflict, or coupon reservation conflict.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'Cart empty, fulfillment validation failed, branch inactive, item unavailable, or coupon rejected.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async placeOrder(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Req() request: Request,
    @Body() body: PlaceOrderRequestDto,
  ): Promise<OrderDetailResponseDto> {
    const idempotencyKey = this.extractIdempotencyKey(request);

    const result = await this.commandBus.execute<
      PlaceOrderFromCartCommand,
      OrderDetailReadModel
    >(
      new PlaceOrderFromCartCommand({
        customerId: principal.userId,
        placedByUserId: principal.userId,
        cartId: body.cartId,
        expectedBranchId: body.branchId,
        fulfillmentType: body.fulfillmentType,
        deliveryAddress: body.deliveryAddress,
        tableNumber: body.tableNumber,
        customerNote: body.customerNote,
        contactName: body.contactName,
        contactPhone: body.contactPhone,
        couponCodes: body.couponCodes,
        expectedFinalTotalInToman: body.expectedFinalTotalInToman,
        idempotencyKey,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List authenticated customer orders',
    description:
      'Returns paginated order summaries belonging to the authenticated customer.',
  })
  @ApiOkResponse({ type: PaginatedOrderSummaryResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid query parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async listCustomerOrders(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: ListCustomerOrdersQueryDto,
  ): Promise<PaginatedOrderSummaryResponseDto> {
    const result = await this.queryBus.execute<
      ListCustomerOrdersQuery,
      PaginatedResult<OrderSummaryReadModel>
    >(
      new ListCustomerOrdersQuery({
        customerId: principal.userId,
        branchId: query.branchId,
        status: query.status,
        fulfillmentType: query.fulfillmentType,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return PaginatedOrderSummaryResponseDto.from(result);
  }

  @Get(':orderId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get customer order by ID',
    description:
      'Returns complete historical order details including itemized snapshots and pricing breakdown for an order belonging to the customer.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid order ID parameter.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Customer does not own this order.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Order was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async getCustomerOrderById(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: OrderIdParamsDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.queryBus.execute<
      GetCustomerOrderByIdQuery,
      OrderDetailReadModel
    >(
      new GetCustomerOrderByIdQuery({
        customerId: principal.userId,
        orderId: params.orderId,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post(':orderId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel customer pending order',
    description:
      'Allows the customer to cancel a pending order before branch confirmation and releases any held promotion reservations.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid cancellation request.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Customer does not own this order.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Order status can no longer be cancelled by the customer.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Cancellation reason is invalid or missing.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async cancelCustomerOrder(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: OrderIdParamsDto,
    @Body() body: CancelOrderRequestDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      CancelOrderByCustomerCommand,
      OrderDetailReadModel
    >(
      new CancelOrderByCustomerCommand({
        customerId: principal.userId,
        orderId: params.orderId,
        reason: body.reason,
      }),
    );

    return OrderDetailResponseDto.from(result);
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
}
