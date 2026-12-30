import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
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
import { ORDER_CANCELLATION_CATEGORY } from '../../../domain/types/order-cancellation-category.type.js';
import { CancelOrderByStaffCommand } from '../../../application/commands/cancel-order-by-staff/cancel-order-by-staff.command.js';
import { CompleteOrderCommand } from '../../../application/commands/complete-order/complete-order.command.js';
import { ConfirmOrderCommand } from '../../../application/commands/confirm-order/confirm-order.command.js';
import { MarkOrderReadyCommand } from '../../../application/commands/mark-order-ready/mark-order-ready.command.js';
import { StartPreparingOrderCommand } from '../../../application/commands/start-preparing-order/start-preparing-order.command.js';
import { GetBranchOrderByIdQuery } from '../../../application/queries/get-branch-order-by-id/get-branch-order-by-id.query.js';
import { ListBranchOrdersQuery } from '../../../application/queries/list-branch-orders/list-branch-orders.query.js';
import { ListOrganizationOrdersQuery } from '../../../application/queries/list-organization-orders/list-organization-orders.query.js';
import type {
  OrderDetailReadModel,
  OrderSummaryReadModel,
} from '../../../application/read-models/order.read-model.js';
import {
  BranchOrderItemParamsDto,
  BranchOrdersParamsDto,
  OrganizationOrderParamsDto,
} from '../dto/order-params.dto.js';
import {
  CancelOrderRequestDto,
  CancelStaffOrderRequestDto,
  ListBranchOrdersQueryDto,
  ListOrganizationOrdersQueryDto,
} from '../dto/order-request.dto.js';
import {
  OrderDetailResponseDto,
  PaginatedOrderSummaryResponseDto,
} from '../dto/order-response.dto.js';

@ApiTags('Organization & Branch Orders')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('organizations/:organizationId')
export class BranchOrdersController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('orders')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List organization orders',
    description:
      'Returns paginated order summaries across the organization with optional branch, status, and fulfillment filters.',
  })
  @ApiOkResponse({ type: PaginatedOrderSummaryResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to read organization orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Organization or specified branch was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async listOrganizationOrders(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: OrganizationOrderParamsDto,
    @Query() query: ListOrganizationOrdersQueryDto,
  ): Promise<PaginatedOrderSummaryResponseDto> {
    const result = await this.queryBus.execute<
      ListOrganizationOrdersQuery,
      PaginatedResult<OrderSummaryReadModel>
    >(
      new ListOrganizationOrdersQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: query.branchId,
        status: query.status,
        fulfillmentType: query.fulfillmentType,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return PaginatedOrderSummaryResponseDto.from(result);
  }

  @Get('branches/:branchId/orders')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List branch orders',
    description:
      'Returns paginated order summaries for a specific branch within the organization.',
  })
  @ApiOkResponse({ type: PaginatedOrderSummaryResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to read branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch was not found in the organization.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async listBranchOrders(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrdersParamsDto,
    @Query() query: ListBranchOrdersQueryDto,
  ): Promise<PaginatedOrderSummaryResponseDto> {
    const result = await this.queryBus.execute<
      ListBranchOrdersQuery,
      PaginatedResult<OrderSummaryReadModel>
    >(
      new ListBranchOrdersQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        status: query.status,
        fulfillmentType: query.fulfillmentType,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return PaginatedOrderSummaryResponseDto.from(result);
  }

  @Get('branches/:branchId/orders/:orderId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get branch order by ID',
    description:
      'Returns full historical details of a specific branch order for authorized organization/branch staff.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to read branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found in the organization.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async getBranchOrderById(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.queryBus.execute<
      GetBranchOrderByIdQuery,
      OrderDetailReadModel
    >(
      new GetBranchOrderByIdQuery({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post('branches/:branchId/orders/:orderId/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm a pending branch order',
    description:
      'Accepts a pending order and confirms any held promotion/coupon reservations.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to manage branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Order status cannot transition to CONFIRMED, promotion reservation expired, or concurrency conflict.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async confirmOrder(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      ConfirmOrderCommand,
      OrderDetailReadModel
    >(
      new ConfirmOrderCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post('branches/:branchId/orders/:orderId/start-preparing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Start preparing a confirmed order',
    description: 'Transitions a confirmed branch order to PREPARING.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to manage branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Order status cannot transition to PREPARING.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async startPreparingOrder(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      StartPreparingOrderCommand,
      OrderDetailReadModel
    >(
      new StartPreparingOrderCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post('branches/:branchId/orders/:orderId/mark-ready')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark an order ready',
    description: 'Transitions a preparing branch order to READY.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to manage branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Order status cannot transition to READY.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async markOrderReady(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      MarkOrderReadyCommand,
      OrderDetailReadModel
    >(
      new MarkOrderReadyCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post('branches/:branchId/orders/:orderId/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Complete a ready order',
    description: 'Transitions a ready branch order to COMPLETED.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid parameters.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to manage branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Order status cannot transition to COMPLETED.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async completeOrder(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      CompleteOrderCommand,
      OrderDetailReadModel
    >(
      new CompleteOrderCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post('branches/:branchId/orders/:orderId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel a branch order as staff',
    description:
      'Cancels a non-completed order by staff (defaults to OPERATIONAL_FAILURE unless explicit category such as BRANCH_REJECTED or CUSTOMER_REQUESTED is provided) and releases held promotion reservations if still pending.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({
    description: 'Invalid cancellation request.',
  })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to manage branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Order can no longer be cancelled.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Cancellation reason or category is invalid.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async cancelOrderByStaff(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
    @Body() body: CancelStaffOrderRequestDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      CancelOrderByStaffCommand,
      OrderDetailReadModel
    >(
      new CancelOrderByStaffCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
        reason: body.reason,
        category: body.category,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }

  @Post('branches/:branchId/orders/:orderId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject a branch order (explicit BRANCH_REJECTED cancellation)',
    description:
      'Explicit branch rejection endpoint recording cancellationCategory=BRANCH_REJECTED, releasing pending promotion reservations, and initiating an idempotent REQUESTED refund under ADR-025/OPEN-16 if paid.',
  })
  @ApiOkResponse({ type: OrderDetailResponseDto })
  @ApiProblemBadRequestResponse({ description: 'Invalid rejection request.' })
  @ApiProblemUnauthorizedResponse({ description: 'Authentication required.' })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Actor lacks permission to manage branch orders.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Branch or order was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'Order can no longer be rejected.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Rejection reason is invalid or missing.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'Database dependency unavailable.',
  })
  async rejectOrderByBranch(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param() params: BranchOrderItemParamsDto,
    @Body() body: CancelOrderRequestDto,
  ): Promise<OrderDetailResponseDto> {
    const result = await this.commandBus.execute<
      CancelOrderByStaffCommand,
      OrderDetailReadModel
    >(
      new CancelOrderByStaffCommand({
        actorUserId: principal.userId,
        organizationId: params.organizationId,
        branchId: params.branchId,
        orderId: params.orderId,
        reason: body.reason,
        category: ORDER_CANCELLATION_CATEGORY.BRANCH_REJECTED,
      }),
    );

    return OrderDetailResponseDto.from(result);
  }
}
