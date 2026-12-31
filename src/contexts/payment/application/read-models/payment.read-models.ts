import type {
  BranchEligibilityMode,
  GatewayHealthStatus,
  MerchantAccountEnvironment,
  MerchantAccountStatus,
  PaymentAttemptStatus,
  PaymentCurrency,
  PaymentInitiationStatus,
  PaymentStatus,
  RefundSourceType,
  RefundStatus,
  RoutingConfigurationMode,
  RoutingDecisionMode,
  RoutingPolicyOwnerType,
  RoutingSelectionMode,
  RoutingStrategy,
} from '../../domain/types/payment.types.js';

export interface PaymentAttemptReadModel {
  readonly id: string;
  readonly paymentId: string;
  readonly initiationId: string | null;
  readonly merchantAccountId: string;
  readonly provider: string;
  readonly credentialVersion: number;
  readonly attemptNumber: number;
  readonly status: PaymentAttemptStatus;
  readonly amountInToman: number;
  readonly refundedExcessAmountInToman: number;
  readonly currency: PaymentCurrency;
  readonly routingDecisionMode: RoutingDecisionMode;
  readonly providerTransactionId: string | null;
  readonly providerReference: string | null;
  readonly redirectUrl: string | null;
  readonly initiatedAt: Date | null;
  readonly verifiedAt: Date | null;
  readonly completedAt: Date | null;
  readonly failureCode: string | null;
  readonly failureMessage: string | null;
  readonly lateSettlement: boolean;
  readonly reconcileAttempts: number;
  readonly nextReconcileAt: Date | null;
  readonly manualReviewRequiredAt: Date | null;
  readonly escalationReason: string | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PaymentInitiationReplayMetadataReadModel {
  readonly initiationId: string;
  readonly status: PaymentInitiationStatus;
  readonly finalAttemptId: string | null;
  readonly replay: boolean;
}

export interface PaymentReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly pricingQuoteId: string;
  readonly orderPayableAmountInToman: number;
  readonly gatewayFeeAmountInToman: number;
  readonly payableAmountInToman: number;
  readonly refundedAmountInToman: number;
  readonly remainingRefundableAmountInToman: number;
  readonly currency: PaymentCurrency;
  readonly status: PaymentStatus;
  readonly expiresAt: Date;
  readonly succeededAt: Date | null;
  readonly succeededAttemptId: string | null;
  readonly lateSettlement: boolean;
  readonly initiation?: PaymentInitiationReplayMetadataReadModel | null;
  readonly attempts: readonly PaymentAttemptReadModel[];
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface MerchantAccountReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: 'ORGANIZATION';
  readonly provider: string;
  readonly displayName: string;
  readonly environment: MerchantAccountEnvironment;
  readonly credentialConfigured: boolean;
  readonly activeCredentialVersion: number;
  readonly branchEligibilityMode: BranchEligibilityMode;
  readonly allowedBranchIds: readonly string[];
  readonly status: MerchantAccountStatus;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface RoutingEntryReadModel {
  readonly merchantAccountId: string;
  readonly priority: number;
  readonly customerSelectable: boolean;
  readonly automaticEligible: boolean;
  readonly enabled: boolean;
}

export interface PaymentRoutingPolicyReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: RoutingPolicyOwnerType;
  readonly ownerBranchId: string | null;
  readonly configurationMode: RoutingConfigurationMode;
  readonly selectionMode: RoutingSelectionMode;
  readonly routingStrategy: RoutingStrategy;
  readonly entries: readonly RoutingEntryReadModel[];
  readonly version: number;
  readonly updatedAt: Date;
}

export interface AvailableGatewayOptionReadModel {
  readonly merchantAccountId: string;
  readonly provider: string;
  readonly displayName: string;
  readonly priority: number;
  readonly healthStatus: GatewayHealthStatus;
  readonly supportsFullRefund: boolean;
  readonly supportsPartialRefund: boolean;
}

export interface AvailableGatewaysReadModel {
  readonly orderId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly selectionMode: RoutingSelectionMode;
  readonly automaticRoutingAllowed: boolean;
  readonly customerSelectionAllowed: boolean;
  readonly options: readonly AvailableGatewayOptionReadModel[];
}

export interface RefundReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly paymentId: string;
  readonly paymentAttemptId: string;
  readonly provider: string;
  readonly merchantAccountId: string;
  readonly credentialVersion: number;
  readonly providerTransactionId: string;
  readonly providerRefundReference: string | null;
  readonly sourceType: RefundSourceType;
  readonly sourceReferenceId: string | null;
  readonly amountInToman: number;
  readonly currency: PaymentCurrency;
  readonly status: RefundStatus;
  readonly reason: string | null;
  readonly requestedByUserId: string;
  readonly approvedByUserId: string | null;
  readonly approvedAt: Date | null;
  readonly approvalNote: string | null;
  readonly rejectedByUserId: string | null;
  readonly rejectedAt: Date | null;
  readonly rejectionReason: string | null;
  readonly manualReference: string | null;
  readonly manualResolutionNote: string | null;
  readonly manualResolvedByUserId: string | null;
  readonly executionAttempts: number;
  readonly reconcileAttempts: number;
  readonly nextReconcileAt: Date | null;
  readonly failureCode: string | null;
  readonly failureMessage: string | null;
  readonly requestedAt: Date;
  readonly completedAt: Date | null;
  readonly updatedAt: Date;
  readonly version: number;
}
