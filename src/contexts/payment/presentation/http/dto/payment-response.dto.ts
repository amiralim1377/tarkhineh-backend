import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type {
  AvailableGatewaysReadModel,
  MerchantAccountReadModel,
  PaymentAttemptReadModel,
  PaymentInitiationReplayMetadataReadModel,
  PaymentReadModel,
  PaymentRoutingPolicyReadModel,
  RefundReadModel,
} from '../../../application/read-models/payment.read-models.js';

export class PaymentInitiationMetadataResponseDto {
  @ApiProperty() initiationId!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional({ nullable: true }) finalAttemptId!: string | null;
  @ApiProperty() replay!: boolean;

  static from(
    m: PaymentInitiationReplayMetadataReadModel,
  ): PaymentInitiationMetadataResponseDto {
    return Object.assign(new PaymentInitiationMetadataResponseDto(), m);
  }
}

export class PaymentAttemptResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() paymentId!: string;
  @ApiPropertyOptional({ nullable: true }) initiationId!: string | null;
  @ApiProperty() merchantAccountId!: string;
  @ApiProperty() provider!: string;
  @ApiProperty() credentialVersion!: number;
  @ApiProperty() attemptNumber!: number;
  @ApiProperty() status!: string;
  @ApiProperty() amountInToman!: number;
  @ApiProperty() refundedExcessAmountInToman!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() routingDecisionMode!: string;
  @ApiPropertyOptional({ nullable: true }) providerTransactionId!:
    string | null;
  @ApiPropertyOptional({ nullable: true }) providerReference!: string | null;
  @ApiPropertyOptional({ nullable: true }) redirectUrl!: string | null;
  @ApiPropertyOptional({ nullable: true }) initiatedAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) verifiedAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) completedAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) failureCode!: string | null;
  @ApiPropertyOptional({ nullable: true }) failureMessage!: string | null;
  @ApiProperty() lateSettlement!: boolean;
  @ApiProperty() reconcileAttempts!: number;
  @ApiPropertyOptional({ nullable: true }) nextReconcileAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) manualReviewRequiredAt!:
    | Date
    | null;
  @ApiPropertyOptional({ nullable: true }) escalationReason!: string | null;
  @ApiProperty() version!: number;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;

  static from(m: PaymentAttemptReadModel): PaymentAttemptResponseDto {
    return Object.assign(new PaymentAttemptResponseDto(), m);
  }
}

export class PaymentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() branchId!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty() pricingQuoteId!: string;
  @ApiProperty() orderPayableAmountInToman!: number;
  @ApiProperty() gatewayFeeAmountInToman!: number;
  @ApiProperty() payableAmountInToman!: number;
  @ApiProperty() refundedAmountInToman!: number;
  @ApiProperty() remainingRefundableAmountInToman!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() status!: string;
  @ApiProperty() expiresAt!: Date;
  @ApiPropertyOptional({ nullable: true }) succeededAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) succeededAttemptId!: string | null;
  @ApiProperty() lateSettlement!: boolean;
  @ApiPropertyOptional({
    type: PaymentInitiationMetadataResponseDto,
    nullable: true,
  })
  initiation?: PaymentInitiationMetadataResponseDto | null;
  @ApiProperty({ type: [PaymentAttemptResponseDto] })
  attempts!: PaymentAttemptResponseDto[];
  @ApiProperty() version!: number;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;

  static from(m: PaymentReadModel): PaymentResponseDto {
    return Object.assign(new PaymentResponseDto(), {
      ...m,
      ...(m.initiation
        ? {
            initiation: PaymentInitiationMetadataResponseDto.from(m.initiation),
          }
        : {}),
      attempts: m.attempts.map((a) => PaymentAttemptResponseDto.from(a)),
    });
  }
}

export class PaymentCallbackAckResponseDto {
  @ApiProperty() received!: boolean;
  @ApiProperty() paymentId!: string;
  @ApiProperty() status!: string;

  static from(m: PaymentReadModel): PaymentCallbackAckResponseDto {
    return Object.assign(new PaymentCallbackAckResponseDto(), {
      received: true,
      paymentId: m.id,
      status: m.status,
    });
  }
}

export class PaginatedPaymentsResponseDto {
  @ApiProperty({ type: [PaymentResponseDto] }) items!: PaymentResponseDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() totalItems!: number;
  @ApiProperty() totalPages!: number;

  static from(
    result: PaginatedResult<PaymentReadModel>,
  ): PaginatedPaymentsResponseDto {
    return Object.assign(new PaginatedPaymentsResponseDto(), {
      items: result.items.map((i) => PaymentResponseDto.from(i)),
      page: result.pagination.page,
      pageSize: result.pagination.pageSize,
      totalItems: result.pagination.totalItems,
      totalPages: result.pagination.totalPages,
    });
  }
}

export class MerchantAccountResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() ownerType!: 'ORGANIZATION';
  @ApiProperty() provider!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() environment!: string;
  @ApiProperty() credentialConfigured!: boolean;
  @ApiProperty() activeCredentialVersion!: number;
  @ApiProperty() branchEligibilityMode!: string;
  @ApiProperty({ type: [String] }) allowedBranchIds!: string[];
  @ApiProperty() status!: string;
  @ApiProperty() version!: number;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;

  static from(m: MerchantAccountReadModel): MerchantAccountResponseDto {
    return Object.assign(new MerchantAccountResponseDto(), {
      ...m,
      allowedBranchIds: [...m.allowedBranchIds],
    });
  }
}

export class PaymentRoutingPolicyResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() ownerType!: string;
  @ApiPropertyOptional({ nullable: true }) ownerBranchId!: string | null;
  @ApiProperty() configurationMode!: string;
  @ApiProperty() selectionMode!: string;
  @ApiProperty() routingStrategy!: string;
  @ApiProperty() entries!: {
    readonly merchantAccountId: string;
    readonly priority: number;
    readonly customerSelectable: boolean;
    readonly automaticEligible: boolean;
    readonly enabled: boolean;
  }[];
  @ApiProperty() version!: number;
  @ApiProperty() updatedAt!: Date;

  static from(
    m: PaymentRoutingPolicyReadModel,
  ): PaymentRoutingPolicyResponseDto {
    return Object.assign(new PaymentRoutingPolicyResponseDto(), {
      ...m,
      entries: [...m.entries],
    });
  }
}

export class AvailableGatewaysResponseDto {
  @ApiProperty() orderId!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() branchId!: string;
  @ApiProperty() selectionMode!: string;
  @ApiProperty() automaticRoutingAllowed!: boolean;
  @ApiProperty() customerSelectionAllowed!: boolean;
  @ApiProperty() options!: AvailableGatewaysReadModel['options'];

  static from(m: AvailableGatewaysReadModel): AvailableGatewaysResponseDto {
    return Object.assign(new AvailableGatewaysResponseDto(), {
      ...m,
      options: [...m.options],
    });
  }
}

export class RefundResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() branchId!: string;
  @ApiProperty() orderId!: string;
  @ApiProperty() paymentId!: string;
  @ApiProperty() paymentAttemptId!: string;
  @ApiProperty() provider!: string;
  @ApiProperty() merchantAccountId!: string;
  @ApiProperty() credentialVersion!: number;
  @ApiProperty() providerTransactionId!: string;
  @ApiPropertyOptional({ nullable: true }) providerRefundReference!:
    string | null;
  @ApiProperty() sourceType!: string;
  @ApiPropertyOptional({ nullable: true }) sourceReferenceId!: string | null;
  @ApiProperty() amountInToman!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() status!: string;
  @ApiPropertyOptional({ nullable: true }) reason!: string | null;
  @ApiProperty() requestedByUserId!: string;
  @ApiPropertyOptional({ nullable: true }) approvedByUserId!: string | null;
  @ApiPropertyOptional({ nullable: true }) approvedAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) approvalNote!: string | null;
  @ApiPropertyOptional({ nullable: true }) rejectedByUserId!: string | null;
  @ApiPropertyOptional({ nullable: true }) rejectedAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) rejectionReason!: string | null;
  @ApiPropertyOptional({ nullable: true }) manualReference!: string | null;
  @ApiPropertyOptional({ nullable: true }) manualResolutionNote!: string | null;
  @ApiPropertyOptional({ nullable: true }) manualResolvedByUserId!:
    string | null;
  @ApiProperty() executionAttempts!: number;
  @ApiProperty() reconcileAttempts!: number;
  @ApiPropertyOptional({ nullable: true }) nextReconcileAt!: Date | null;
  @ApiPropertyOptional({ nullable: true }) failureCode!: string | null;
  @ApiPropertyOptional({ nullable: true }) failureMessage!: string | null;
  @ApiProperty() requestedAt!: Date;
  @ApiPropertyOptional({ nullable: true }) completedAt!: Date | null;
  @ApiProperty() updatedAt!: Date;
  @ApiProperty() version!: number;

  static from(m: RefundReadModel): RefundResponseDto {
    return Object.assign(new RefundResponseDto(), m);
  }
}

export class PaginatedRefundsResponseDto {
  @ApiProperty({ type: [RefundResponseDto] }) items!: RefundResponseDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() totalItems!: number;
  @ApiProperty() totalPages!: number;

  static from(
    result: PaginatedResult<RefundReadModel>,
  ): PaginatedRefundsResponseDto {
    return Object.assign(new PaginatedRefundsResponseDto(), {
      items: result.items.map((i) => RefundResponseDto.from(i)),
      page: result.pagination.page,
      pageSize: result.pagination.pageSize,
      totalItems: result.pagination.totalItems,
      totalPages: result.pagination.totalPages,
    });
  }
}
