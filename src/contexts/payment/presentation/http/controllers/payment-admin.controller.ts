import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  Patch,
  Post,
  Put,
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

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import { ReconcilePaymentCommand } from '../../../application/commands/payment.commands.js';
import {
  ApproveRefundCommand,
  CancelRefundCommand,
  CompleteManualRefundCommand,
  EscalateRefundToManualCommand,
  FailManualRefundCommand,
  RejectRefundCommand,
  RequestRefundCommand,
  RetryRefundCommand,
} from '../../../application/commands/refund.commands.js';
import {
  ConfigureBranchRoutingPolicyCommand,
  ConfigureOrganizationRoutingPolicyCommand,
  CreateMerchantAccountCommand,
  DeactivateMerchantAccountCommand,
  UpdateMerchantAccountCommand,
} from '../../../application/commands/routing.commands.js';
import { PaymentOperationsService } from '../../../application/services/payment-operations.service.js';
import type {
  PaymentDeliveryBacklogReadModel,
  PaymentOperationalMetricsReadModel,
  PaymentSettlementRecoveryInspectionItem,
  PaymentStuckRefundInspectionItem,
} from '../../../application/ports/payment-operations.port.js';
import {
  GetRefundByIdQuery,
  GetRoutingPolicyQuery,
  ListMerchantAccountsQuery,
  ListPaymentsQuery,
  ListRefundsQuery,
} from '../../../application/queries/payment.queries.js';
import type {
  MerchantAccountReadModel,
  PaymentReadModel,
  PaymentRoutingPolicyReadModel,
  RefundReadModel,
} from '../../../application/read-models/payment.read-models.js';
import {
  ApproveRefundRequestDto,
  CompleteManualRefundRequestDto,
  ConfigureBranchRoutingRequestDto,
  ConfigureOrganizationRoutingRequestDto,
  CreateMerchantAccountRequestDto,
  ListPaymentsQueryDto,
  ListRefundsQueryDto,
  RefundReasonRequestDto,
  RequestRefundRequestDto,
  RequiredRefundReasonRequestDto,
  TargetPaymentAttemptRequestDto,
  UpdateMerchantAccountRequestDto,
} from '../dto/payment-request.dto.js';
import {
  MerchantAccountResponseDto,
  PaginatedPaymentsResponseDto,
  PaginatedRefundsResponseDto,
  PaymentResponseDto,
  PaymentRoutingPolicyResponseDto,
  RefundResponseDto,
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

@ApiTags('Organization & Branch Payments')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('organizations/:organizationId')
export class PaymentAdminController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    @Optional()
    private readonly operationsService?: PaymentOperationsService,
  ) {}

  @Get('payment-accounts')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List organization-owned merchant accounts (credentials redacted)',
  })
  @ApiOkResponse({ type: [MerchantAccountResponseDto] })
  @ApiProblemUnauthorizedResponse()
  async listMerchantAccounts(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
  ): Promise<MerchantAccountResponseDto[]> {
    const result = await this.queryBus.execute<
      ListMerchantAccountsQuery,
      readonly MerchantAccountReadModel[]
    >(
      new ListMerchantAccountsQuery({
        actorUserId: principal.userId,
        organizationId,
      }),
    );
    return result.map((item) => MerchantAccountResponseDto.from(item));
  }

  @Post('payment-accounts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create an organization-owned merchant account' })
  @ApiCreatedResponse({ type: MerchantAccountResponseDto })
  @ApiProblemBadRequestResponse()
  @ApiProblemUnauthorizedResponse()
  async createMerchantAccount(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Body() body: CreateMerchantAccountRequestDto,
  ): Promise<MerchantAccountResponseDto> {
    const result = await this.commandBus.execute<
      CreateMerchantAccountCommand,
      MerchantAccountReadModel
    >(
      new CreateMerchantAccountCommand({
        actorUserId: principal.userId,
        organizationId,
        provider: body.provider,
        displayName: body.displayName,
        environment: body.environment,
        credentialSecretRef: body.credentialSecretRef,
        branchEligibilityMode: body.branchEligibilityMode,
        allowedBranchIds: body.allowedBranchIds,
        status: body.status,
      }),
    );
    return MerchantAccountResponseDto.from(result);
  }

  @Patch('payment-accounts/:merchantAccountId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update an organization-owned merchant account' })
  @ApiOkResponse({ type: MerchantAccountResponseDto })
  async updateMerchantAccount(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('merchantAccountId') merchantAccountId: string,
    @Body() body: UpdateMerchantAccountRequestDto,
  ): Promise<MerchantAccountResponseDto> {
    const result = await this.commandBus.execute<
      UpdateMerchantAccountCommand,
      MerchantAccountReadModel
    >(
      new UpdateMerchantAccountCommand({
        actorUserId: principal.userId,
        organizationId,
        merchantAccountId,
        displayName: body.displayName,
        credentialSecretRef: body.credentialSecretRef,
        rotateCredentialVersion: body.rotateCredentialVersion,
        branchEligibilityMode: body.branchEligibilityMode,
        allowedBranchIds: body.allowedBranchIds,
        status: body.status,
      }),
    );
    return MerchantAccountResponseDto.from(result);
  }

  @Post('payment-accounts/:merchantAccountId/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Deactivate an organization-owned merchant account',
  })
  @ApiOkResponse({ type: MerchantAccountResponseDto })
  async deactivateMerchantAccount(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('merchantAccountId') merchantAccountId: string,
  ): Promise<MerchantAccountResponseDto> {
    const result = await this.commandBus.execute<
      DeactivateMerchantAccountCommand,
      MerchantAccountReadModel
    >(
      new DeactivateMerchantAccountCommand({
        actorUserId: principal.userId,
        organizationId,
        merchantAccountId,
      }),
    );
    return MerchantAccountResponseDto.from(result);
  }

  @Get('payment-routing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get organization default payment routing policy' })
  @ApiOkResponse({ type: PaymentRoutingPolicyResponseDto })
  async getOrganizationRouting(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
  ): Promise<PaymentRoutingPolicyResponseDto> {
    const result = await this.queryBus.execute<
      GetRoutingPolicyQuery,
      PaymentRoutingPolicyReadModel
    >(
      new GetRoutingPolicyQuery({
        actorUserId: principal.userId,
        organizationId,
      }),
    );
    return PaymentRoutingPolicyResponseDto.from(result);
  }

  @Put('payment-routing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Configure organization default payment routing policy',
  })
  @ApiOkResponse({ type: PaymentRoutingPolicyResponseDto })
  async configureOrganizationRouting(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Body() body: ConfigureOrganizationRoutingRequestDto,
  ): Promise<PaymentRoutingPolicyResponseDto> {
    const result = await this.commandBus.execute<
      ConfigureOrganizationRoutingPolicyCommand,
      PaymentRoutingPolicyReadModel
    >(
      new ConfigureOrganizationRoutingPolicyCommand({
        actorUserId: principal.userId,
        organizationId,
        selectionMode: body.selectionMode,
        entries: body.entries,
      }),
    );
    return PaymentRoutingPolicyResponseDto.from(result);
  }

  @Get('branches/:branchId/payment-routing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get effective branch payment routing policy' })
  @ApiOkResponse({ type: PaymentRoutingPolicyResponseDto })
  async getBranchRouting(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
  ): Promise<PaymentRoutingPolicyResponseDto> {
    const result = await this.queryBus.execute<
      GetRoutingPolicyQuery,
      PaymentRoutingPolicyReadModel
    >(
      new GetRoutingPolicyQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId,
      }),
    );
    return PaymentRoutingPolicyResponseDto.from(result);
  }

  @Put('branches/:branchId/payment-routing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Configure branch payment routing as INHERIT or OVERRIDE',
  })
  @ApiOkResponse({ type: PaymentRoutingPolicyResponseDto })
  async configureBranchRouting(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Body() body: ConfigureBranchRoutingRequestDto,
  ): Promise<PaymentRoutingPolicyResponseDto> {
    const result = await this.commandBus.execute<
      ConfigureBranchRoutingPolicyCommand,
      PaymentRoutingPolicyReadModel
    >(
      new ConfigureBranchRoutingPolicyCommand({
        actorUserId: principal.userId,
        organizationId,
        branchId,
        configurationMode: body.configurationMode,
        selectionMode: body.selectionMode,
        entries: body.entries,
      }),
    );
    return PaymentRoutingPolicyResponseDto.from(result);
  }

  @Get('payments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List organization payments' })
  @ApiOkResponse({ type: PaginatedPaymentsResponseDto })
  async listOrganizationPayments(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Query() query: ListPaymentsQueryDto,
  ): Promise<PaginatedPaymentsResponseDto> {
    const result = await this.queryBus.execute<
      ListPaymentsQuery,
      PaginatedResult<PaymentReadModel>
    >(
      new ListPaymentsQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId: query.branchId,
        status: query.status,
        orderId: query.orderId,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );
    return PaginatedPaymentsResponseDto.from(result);
  }

  @Get('branches/:branchId/payments')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List branch payments' })
  @ApiOkResponse({ type: PaginatedPaymentsResponseDto })
  async listBranchPayments(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('branchId') branchId: string,
    @Query() query: ListPaymentsQueryDto,
  ): Promise<PaginatedPaymentsResponseDto> {
    const result = await this.queryBus.execute<
      ListPaymentsQuery,
      PaginatedResult<PaymentReadModel>
    >(
      new ListPaymentsQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId,
        status: query.status,
        orderId: query.orderId,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );
    return PaginatedPaymentsResponseDto.from(result);
  }

  @Post('payments/:paymentId/reconcile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Trigger manual provider inquiry/reconciliation for a payment',
  })
  @ApiOkResponse({ type: PaymentResponseDto })
  async reconcilePayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('paymentId') paymentId: string,
    @Body() body?: TargetPaymentAttemptRequestDto,
  ): Promise<PaymentResponseDto> {
    const result = await this.commandBus.execute<
      ReconcilePaymentCommand,
      PaymentReadModel
    >(
      new ReconcilePaymentCommand({
        actorUserId: principal.userId,
        organizationId,
        paymentId,
        attemptId: body?.attemptId ?? null,
      }),
    );
    return PaymentResponseDto.from(result);
  }

  @Post('payments/:paymentId/refunds')
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({
    summary:
      'Request a full or partial refund (awaits organization manager approval)',
  })
  @ApiCreatedResponse({ type: RefundResponseDto })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description:
      'Refund exceeds remaining refundable amount or payment not settled.',
  })
  async requestRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('paymentId') paymentId: string,
    @Req() request: Request,
    @Body() body: RequestRefundRequestDto,
  ): Promise<RefundResponseDto> {
    const idempotencyKey = extractRequiredIdempotencyKey(request);
    const result = await this.commandBus.execute<
      RequestRefundCommand,
      RefundReadModel
    >(
      new RequestRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        paymentId,
        paymentAttemptId: body.paymentAttemptId ?? null,
        amountInToman: body.amountInToman,
        idempotencyKey,
        reason: body.reason,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Get('refunds')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List organization refunds' })
  @ApiOkResponse({ type: PaginatedRefundsResponseDto })
  async listRefunds(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Query() query: ListRefundsQueryDto,
  ): Promise<PaginatedRefundsResponseDto> {
    const result = await this.queryBus.execute<
      ListRefundsQuery,
      PaginatedResult<RefundReadModel>
    >(
      new ListRefundsQuery({
        actorUserId: principal.userId,
        organizationId,
        branchId: query.branchId,
        paymentId: query.paymentId,
        orderId: query.orderId,
        status: query.status,
        page: query.page,
        pageSize: query.pageSize,
      }),
    );
    return PaginatedRefundsResponseDto.from(result);
  }

  @Get('refunds/:refundId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get refund details by ID' })
  @ApiOkResponse({ type: RefundResponseDto })
  async getRefundById(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
  ): Promise<RefundResponseDto> {
    const result = await this.queryBus.execute<
      GetRefundByIdQuery,
      RefundReadModel
    >(
      new GetRefundByIdQuery({
        actorUserId: principal.userId,
        organizationId,
        refundId,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Approve and execute a requested refund (organization manager only)',
  })
  @ApiOkResponse({ type: RefundResponseDto })
  async approveRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
    @Body() body: ApproveRefundRequestDto,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      ApproveRefundCommand,
      RefundReadModel
    >(
      new ApproveRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
        note: body.note,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject a requested refund (organization manager only)',
  })
  @ApiOkResponse({ type: RefundResponseDto })
  async rejectRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
    @Body() body: RefundReasonRequestDto,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      RejectRefundCommand,
      RefundReadModel
    >(
      new RejectRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
        reason: body.reason,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a refund before execution begins' })
  @ApiOkResponse({ type: RefundResponseDto })
  async cancelRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
    @Body() body: RefundReasonRequestDto,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      CancelRefundCommand,
      RefundReadModel
    >(
      new CancelRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
        reason: body.reason,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a definitively FAILED refund' })
  @ApiOkResponse({ type: RefundResponseDto })
  async retryRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      RetryRefundCommand,
      RefundReadModel
    >(
      new RetryRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/escalate-manual')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Escalate a refund to MANUAL_ACTION_REQUIRED for explicit ops payout',
  })
  @ApiOkResponse({ type: RefundResponseDto })
  async escalateManualRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
    @Body() body: RequiredRefundReasonRequestDto,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      EscalateRefundToManualCommand,
      RefundReadModel
    >(
      new EscalateRefundToManualCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
        reason: body.reason,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/complete-manual')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark a MANUAL_ACTION_REQUIRED refund as completed by manager',
  })
  @ApiOkResponse({ type: RefundResponseDto })
  async completeManualRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
    @Body() body: CompleteManualRefundRequestDto,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      CompleteManualRefundCommand,
      RefundReadModel
    >(
      new CompleteManualRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
        manualReference: body.manualReference,
        note: body.note,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Post('refunds/:refundId/fail-manual')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Mark a MANUAL_ACTION_REQUIRED refund as failed (releases capacity)',
  })
  @ApiOkResponse({ type: RefundResponseDto })
  async failManualRefund(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('refundId') refundId: string,
    @Body() body: RequiredRefundReasonRequestDto,
  ): Promise<RefundResponseDto> {
    const result = await this.commandBus.execute<
      FailManualRefundCommand,
      RefundReadModel
    >(
      new FailManualRefundCommand({
        actorUserId: principal.userId,
        organizationId,
        refundId,
        reason: body.reason,
      }),
    );
    return RefundResponseDto.from(result);
  }

  @Get('payment-operations/metrics')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Inspect organization payment operational backlog, gateway health, and worker queue metrics',
  })
  async getOperationalMetrics(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
  ): Promise<PaymentOperationalMetricsReadModel> {
    if (!this.operationsService) {
      throw new BadRequestException('Payment operations service unavailable.');
    }
    return this.operationsService.getOperationalMetrics({
      actorUserId: principal.userId,
      organizationId,
    });
  }

  @Get('payment-operations/settlement-recoveries')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Inspect PENDING_APPLY and MANUAL_REVIEW_REQUIRED verified settlement recoveries',
  })
  async listSettlementRecoveries(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
  ): Promise<readonly PaymentSettlementRecoveryInspectionItem[]> {
    if (!this.operationsService) {
      throw new BadRequestException('Payment operations service unavailable.');
    }
    return this.operationsService.listSettlementRecoveries({
      actorUserId: principal.userId,
      organizationId,
    });
  }

  @Get('payment-operations/stuck-refunds')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Inspect PROCESSING, UNKNOWN, and MANUAL_ACTION_REQUIRED refunds',
  })
  async listStuckRefunds(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
  ): Promise<readonly PaymentStuckRefundInspectionItem[]> {
    if (!this.operationsService) {
      throw new BadRequestException('Payment operations service unavailable.');
    }
    return this.operationsService.listStuckRefunds({
      actorUserId: principal.userId,
      organizationId,
    });
  }

  @Get('payment-operations/delivery-backlog')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Inspect failed/dead callback inbox and outbox events',
  })
  async listDeliveryBacklog(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
  ): Promise<PaymentDeliveryBacklogReadModel> {
    if (!this.operationsService) {
      throw new BadRequestException('Payment operations service unavailable.');
    }
    return this.operationsService.listDeliveryBacklog({
      actorUserId: principal.userId,
      organizationId,
    });
  }

  @Post('payment-operations/settlement-recoveries/:recoveryId/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Safely re-apply an already gateway-verified settlement recovery record (manager only)',
  })
  async retrySettlementRecovery(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('recoveryId') recoveryId: string,
    @Body() body: RequiredRefundReasonRequestDto,
  ): Promise<{
    readonly recoveryId: string;
    readonly paymentId: string;
    readonly attemptId: string;
    readonly status: string;
  }> {
    if (!this.operationsService) {
      throw new BadRequestException('Payment operations service unavailable.');
    }
    return this.operationsService.retrySettlementRecovery({
      actorUserId: principal.userId,
      organizationId,
      recoveryId,
      reason: body.reason,
    });
  }

  @Post('payment-operations/outbox/:outboxId/requeue')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Requeue a DEAD or RETRYABLE_FAILURE outbox event (manager only)',
  })
  async requeueFailedOutboxEvent(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('organizationId') organizationId: string,
    @Param('outboxId') outboxId: string,
    @Body() body: RequiredRefundReasonRequestDto,
  ): Promise<{
    readonly id: string;
    readonly eventType: string;
    readonly status: string;
  }> {
    if (!this.operationsService) {
      throw new BadRequestException('Payment operations service unavailable.');
    }
    return this.operationsService.requeueFailedOutboxEvent({
      actorUserId: principal.userId,
      organizationId,
      outboxId,
      reason: body.reason,
    });
  }
}
