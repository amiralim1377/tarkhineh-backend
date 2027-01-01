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
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';

import { RATE_LIMIT_POLICIES } from '../../../../../config/rate-limit.policies.js';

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
  CancelPaymentCommand,
  InitiatePaymentCommand,
  ProcessPaymentCallbackCommand,
  VerifyPaymentCommand,
} from '../../../application/commands/payment.commands.js';
import {
  GetAvailablePaymentGatewaysQuery,
  GetPaymentByIdQuery,
  GetPaymentByOrderIdQuery,
} from '../../../application/queries/payment.queries.js';
import type {
  AvailableGatewaysReadModel,
  PaymentReadModel,
} from '../../../application/read-models/payment.read-models.js';
import {
  CancelPaymentRequestDto,
  InitiatePaymentRequestDto,
  TargetPaymentAttemptRequestDto,
} from '../dto/payment-request.dto.js';
import {
  AvailableGatewaysResponseDto,
  PaymentCallbackAckResponseDto,
  PaymentResponseDto,
} from '../dto/payment-response.dto.js';

function extractRequiredIdempotencyKey(request: Request): string {
  const raw = request.headers['idempotency-key'];
  if (raw === undefined || Array.isArray(raw)) {
    throw new BadRequestException(
      'A single Idempotency-Key header is required.',
    );
  }
  const trimmed = raw.trim();
  if (!/^[\x21-\x7E]{1,128}$/.test(trimmed)) {
    throw new BadRequestException(
      'Idempotency-Key header must be 1 to 128 visible non-whitespace ASCII characters.',
    );
  }
  return trimmed;
}

@ApiTags('Payments')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller()
export class CustomerPaymentsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('orders/:orderId/payment-gateways')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List safe eligible payment gateway options for an order',
  })
  @ApiOkResponse({ type: AvailableGatewaysResponseDto })
  @ApiProblemUnauthorizedResponse()
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Customer does not own this order.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Order or routing policy was not found.',
  })
  async listAvailableGateways(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId') orderId: string,
  ): Promise<AvailableGatewaysResponseDto> {
    const result = await this.queryBus.execute<
      GetAvailablePaymentGatewaysQuery,
      AvailableGatewaysReadModel
    >(
      new GetAvailablePaymentGatewaysQuery({
        customerId: principal.userId,
        orderId,
      }),
    );
    return AvailableGatewaysResponseDto.from(result);
  }

  @Post('orders/:orderId/payments')
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description:
      'Required idempotency key (1-128 visible non-whitespace ASCII chars).',
  })
  @ApiOperation({
    summary: 'Create/reuse a payment and initiate an online gateway attempt',
    description:
      'Amount is always resolved server-side from the trusted Order snapshot; client amounts are rejected.',
  })
  @ApiCreatedResponse({ type: PaymentResponseDto })
  @ApiProblemBadRequestResponse()
  @ApiProblemUnauthorizedResponse()
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'Customer does not own this order.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Idempotency conflict, active attempt in progress, or UNKNOWN outcome awaiting reconciliation.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'Order not eligible, routing disallowed, or no gateway available.',
  })
  @ApiProblemServiceUnavailableResponse()
  async initiatePayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId') orderId: string,
    @Req() request: Request,
    @Body() body: InitiatePaymentRequestDto,
  ): Promise<PaymentResponseDto> {
    const idempotencyKey = extractRequiredIdempotencyKey(request);
    const result = await this.commandBus.execute<
      InitiatePaymentCommand,
      PaymentReadModel
    >(
      new InitiatePaymentCommand({
        customerId: principal.userId,
        orderId,
        idempotencyKey,
        selectedMerchantAccountId: body.selectedMerchantAccountId,
        allowAutomaticFallback: body.allowAutomaticFallback,
      }),
    );
    return PaymentResponseDto.from(result);
  }

  @Get('orders/:orderId/payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get the current or latest payment for an order' })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiProblemUnauthorizedResponse()
  async getPaymentByOrder(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId') orderId: string,
  ): Promise<PaymentResponseDto> {
    const result = await this.queryBus.execute<
      GetPaymentByOrderIdQuery,
      PaymentReadModel
    >(
      new GetPaymentByOrderIdQuery({
        actorUserId: principal.userId,
        orderId,
      }),
    );
    return PaymentResponseDto.from(result);
  }

  @Get('payments/:paymentId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get payment details by ID' })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiProblemUnauthorizedResponse()
  async getPaymentById(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('paymentId') paymentId: string,
  ): Promise<PaymentResponseDto> {
    const result = await this.queryBus.execute<
      GetPaymentByIdQuery,
      PaymentReadModel
    >(
      new GetPaymentByIdQuery({
        actorUserId: principal.userId,
        paymentId,
      }),
    );
    return PaymentResponseDto.from(result);
  }

  @Post('payments/:paymentId/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Trigger server-side verification/inquiry for a payment',
  })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiProblemUnauthorizedResponse()
  async verifyPayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('paymentId') paymentId: string,
    @Body() body: TargetPaymentAttemptRequestDto,
  ): Promise<PaymentResponseDto> {
    const result = await this.commandBus.execute<
      VerifyPaymentCommand,
      PaymentReadModel
    >(
      new VerifyPaymentCommand({
        actorUserId: principal.userId,
        paymentId,
        attemptId: body?.attemptId ?? null,
      }),
    );
    return PaymentResponseDto.from(result);
  }

  @Post('payments/:paymentId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel an unsettled payment with no in-flight or UNKNOWN attempt',
  })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiProblemUnauthorizedResponse()
  async cancelPayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('paymentId') paymentId: string,
    @Body() body: CancelPaymentRequestDto,
  ): Promise<PaymentResponseDto> {
    const result = await this.commandBus.execute<
      CancelPaymentCommand,
      PaymentReadModel
    >(
      new CancelPaymentCommand({
        actorUserId: principal.userId,
        paymentId,
        reason: body.reason,
      }),
    );
    return PaymentResponseDto.from(result);
  }
}

@ApiTags('Payment Callbacks & Webhooks')
@Auth(AuthType.None)
@Controller('payments')
export class PaymentCallbacksController {
  constructor(private readonly commandBus: CommandBus) {}

  @Throttle({ default: RATE_LIMIT_POLICIES.paymentCallback })
  @Get('callbacks/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Handle provider browser redirect callback',
    description:
      'Untrusted trigger only: validates token/signature and executes server-to-server verification before confirming settlement.',
  })
  @ApiOkResponse({ type: PaymentCallbackAckResponseDto })
  async handleGetCallback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string | undefined>,
    @Req() request: Request,
  ): Promise<PaymentCallbackAckResponseDto> {
    const result = await this.commandBus.execute<
      ProcessPaymentCallbackCommand,
      PaymentReadModel
    >(
      new ProcessPaymentCallbackCommand({
        provider,
        attemptId: query.attemptId,
        headers: request.headers,
        query,
        body: {},
      }),
    );
    return PaymentCallbackAckResponseDto.from(result);
  }

  @Throttle({ default: RATE_LIMIT_POLICIES.paymentCallback })
  @Post('callbacks/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Handle provider POST callback',
  })
  @ApiOkResponse({ type: PaymentCallbackAckResponseDto })
  async handlePostCallback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string | undefined>,
    @Body() body: Record<string, unknown>,
    @Req() request: Request,
  ): Promise<PaymentCallbackAckResponseDto> {
    const result = await this.commandBus.execute<
      ProcessPaymentCallbackCommand,
      PaymentReadModel
    >(
      new ProcessPaymentCallbackCommand({
        provider,
        attemptId: query.attemptId,
        headers: request.headers,
        query,
        body: body ?? {},
      }),
    );
    return PaymentCallbackAckResponseDto.from(result);
  }

  @Throttle({ default: RATE_LIMIT_POLICIES.paymentWebhook })
  @Post('webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Handle provider server-to-server webhook notification',
  })
  @ApiOkResponse({ type: PaymentCallbackAckResponseDto })
  async handleWebhook(
    @Param('provider') provider: string,
    @Query() query: Record<string, string | undefined>,
    @Body() body: Record<string, unknown>,
    @Req() request: Request,
  ): Promise<PaymentCallbackAckResponseDto> {
    const result = await this.commandBus.execute<
      ProcessPaymentCallbackCommand,
      PaymentReadModel
    >(
      new ProcessPaymentCallbackCommand({
        provider,
        attemptId: query.attemptId,
        headers: request.headers,
        query,
        body: body ?? {},
      }),
    );
    return PaymentCallbackAckResponseDto.from(result);
  }
}
