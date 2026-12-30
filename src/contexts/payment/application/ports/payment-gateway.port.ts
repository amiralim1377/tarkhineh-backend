import type {
  MerchantAccountEnvironment,
  PaymentCurrency,
} from '../../domain/types/payment.types.js';
import type { ResolvedGatewayCredentials } from './payment-secret-resolver.port.js';

export const PAYMENT_GATEWAY_REGISTRY = Symbol('PAYMENT_GATEWAY_REGISTRY');

export interface GatewayCapabilities {
  readonly supportsInitiation: boolean;
  readonly supportsVerification: boolean;
  readonly supportsInquiry: boolean;
  readonly supportsFullRefund: boolean;
  readonly supportsPartialRefund: boolean;
  readonly supportsWebhook: boolean;
  readonly supportsCallbackSignatureValidation: boolean;
  readonly supportedCurrencies: readonly PaymentCurrency[];
  readonly supportedEnvironments: readonly MerchantAccountEnvironment[];
}

export interface InitiateGatewayPaymentInput {
  readonly attemptId: string;
  readonly paymentId: string;
  readonly orderId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly merchantAccountId: string;
  readonly environment: MerchantAccountEnvironment;
  readonly amountInToman: number;
  readonly currency: PaymentCurrency;
  readonly callbackUrl: string;
  readonly callbackToken: string;
  readonly credentials: ResolvedGatewayCredentials;
}

export type GatewayInitiationResult =
  | {
      readonly outcome: 'AWAITING_CUSTOMER';
      readonly redirectUrl: string;
      readonly providerTransactionId?: string | null;
      readonly providerReference?: string | null;
    }
  | {
      readonly outcome: 'FAILED_DEFINITIVE';
      readonly failureCode: string;
      readonly failureMessage: string;
    }
  | {
      readonly outcome: 'UNKNOWN';
      readonly reasonCode: string;
      readonly reasonMessage: string;
    };

export interface VerifyGatewayPaymentInput {
  readonly attemptId: string;
  readonly paymentId: string;
  readonly merchantAccountId: string;
  readonly environment: MerchantAccountEnvironment;
  readonly expectedAmountInToman: number;
  readonly expectedCurrency: PaymentCurrency;
  readonly providerTransactionId: string | null;
  readonly providerReference: string | null;
  readonly callbackParams?: Readonly<Record<string, string>>;
  readonly credentials: ResolvedGatewayCredentials;
}

export type GatewayVerificationResult =
  | {
      readonly outcome: 'SUCCEEDED';
      readonly providerTransactionId: string;
      readonly providerReference?: string | null;
      readonly verifiedAmountInToman: number;
      readonly verifiedCurrency: PaymentCurrency;
      readonly verifiedAt: Date;
    }
  | {
      readonly outcome: 'PENDING';
      readonly statusCode?: string | null;
    }
  | {
      readonly outcome: 'FAILED_DEFINITIVE';
      readonly failureCode: string;
      readonly failureMessage: string;
    }
  | {
      readonly outcome: 'UNKNOWN';
      readonly reasonCode: string;
      readonly reasonMessage: string;
    };

export interface RefundGatewayPaymentInput {
  readonly refundId: string;
  readonly paymentId: string;
  readonly paymentAttemptId: string;
  readonly merchantAccountId: string;
  readonly environment: MerchantAccountEnvironment;
  readonly originalProviderTransactionId: string;
  readonly refundAmountInToman: number;
  readonly originalAmountInToman: number;
  readonly currency: PaymentCurrency;
  readonly isPartialRefund: boolean;
  readonly idempotencyKey: string;
  readonly credentials: ResolvedGatewayCredentials;
}

export type GatewayRefundResult =
  | {
      readonly outcome: 'SUCCEEDED';
      readonly providerRefundReference: string;
      readonly completedAt: Date;
    }
  | {
      readonly outcome: 'PROCESSING';
      readonly providerRefundReference?: string | null;
    }
  | {
      readonly outcome: 'FAILED_DEFINITIVE';
      readonly failureCode: string;
      readonly failureMessage: string;
    }
  | {
      readonly outcome: 'UNKNOWN';
      readonly reasonCode: string;
      readonly reasonMessage: string;
    }
  | {
      readonly outcome: 'UNSUPPORTED';
      readonly reason: string;
    };

export interface InquireGatewayRefundInput {
  readonly refundId: string;
  readonly merchantAccountId: string;
  readonly environment: MerchantAccountEnvironment;
  readonly originalProviderTransactionId: string;
  readonly providerRefundReference: string | null;
  readonly idempotencyKey: string;
  readonly credentials: ResolvedGatewayCredentials;
}

export interface ValidateGatewayCallbackInput {
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly query: Readonly<Record<string, string | undefined>>;
  readonly body: Readonly<Record<string, unknown>>;
  readonly expectedCallbackTokenHash?: string | null;
  readonly credentials: ResolvedGatewayCredentials;
}

export interface GatewayCallbackValidationResult {
  readonly valid: boolean;
  readonly attemptId: string | null;
  readonly providerTransactionId: string | null;
  readonly providerReference: string | null;
  readonly deduplicationKey: string | null;
  readonly eventKind: 'CALLBACK' | 'WEBHOOK';
  readonly reasonCode: string | null;
}

export interface PaymentGatewayPort {
  readonly provider: string;
  readonly capabilities: GatewayCapabilities;

  initiatePayment(
    input: InitiateGatewayPaymentInput,
  ): Promise<GatewayInitiationResult>;

  verifyPayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<GatewayVerificationResult>;

  inquirePayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<GatewayVerificationResult>;

  refundPayment(
    input: RefundGatewayPaymentInput,
  ): Promise<GatewayRefundResult>;

  inquireRefund(
    input: InquireGatewayRefundInput,
  ): Promise<GatewayRefundResult>;

  validateCallback(
    input: ValidateGatewayCallbackInput,
  ): GatewayCallbackValidationResult;
}

export interface PaymentGatewayRegistry {
  getAdapter(provider: string): PaymentGatewayPort;
  findAdapter(provider: string): PaymentGatewayPort | null;
  listRegisteredProviders(): readonly string[];
}
