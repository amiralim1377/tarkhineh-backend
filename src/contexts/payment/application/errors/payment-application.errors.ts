import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import {
  ERROR_CATEGORY,
  type ErrorCategory,
} from '../../../../shared/errors/error-category.js';

export class PaymentNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(paymentId: string) {
    super(`Payment "${paymentId}" was not found.`);
  }
}

export class PaymentAttemptNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.ATTEMPT_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(attemptId: string) {
    super(`Payment attempt "${attemptId}" was not found.`);
  }
}

export class MerchantAccountNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.MERCHANT_ACCOUNT_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(merchantAccountId: string) {
    super(`Merchant account "${merchantAccountId}" was not found.`);
  }
}

export class MerchantAccountDuplicateError extends ApplicationError {
  override readonly code = 'PAYMENT.MERCHANT_ACCOUNT_DUPLICATE';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor() {
    super(
      'A merchant account with the same provider, environment, and credential reference already exists in this organization.',
    );
  }
}

export class MerchantAccountCredentialRefUnavailableError extends ApplicationError {
  override readonly code = 'PAYMENT.MERCHANT_ACCOUNT_CREDENTIAL_UNAVAILABLE';
  override readonly category: ErrorCategory = ERROR_CATEGORY.BUSINESS_RULE;

  constructor() {
    super(
      'The requested credential reference is unavailable or not configured for this organization.',
    );
  }
}

export class PaymentRoutingPolicyNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.ROUTING_POLICY_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(scope: string) {
    super(`Payment routing policy was not found for ${scope}.`);
  }
}

export class RefundNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.REFUND_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(refundId: string) {
    super(`Refund "${refundId}" was not found.`);
  }
}

export class PaymentOrderNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.ORDER_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(orderId: string) {
    super(`Order "${orderId}" was not found.`);
  }
}

export class PaymentOrderNotEligibleError extends ApplicationError {
  override readonly code = 'PAYMENT.ORDER_NOT_ELIGIBLE';
  override readonly category: ErrorCategory = ERROR_CATEGORY.BUSINESS_RULE;

  constructor(orderId: string, reason: string) {
    super(`Order "${orderId}" is not eligible for payment: ${reason}`);
  }
}

export class PaymentBranchNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.BRANCH_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(branchId: string) {
    super(`Branch "${branchId}" was not found in the organization.`);
  }
}

export class PaymentOrganizationNotFoundError extends ApplicationError {
  override readonly code = 'PAYMENT.ORGANIZATION_NOT_FOUND';
  override readonly category: ErrorCategory = ERROR_CATEGORY.NOT_FOUND;

  constructor(organizationId: string) {
    super(`Organization "${organizationId}" was not found.`);
  }
}

export class PaymentAuthorizationDeniedError extends ApplicationError {
  override readonly code = 'PAYMENT.AUTHORIZATION_DENIED';
  override readonly category: ErrorCategory = ERROR_CATEGORY.AUTHORIZATION;

  constructor(
    message = 'Actor is not authorized to perform this payment action.',
  ) {
    super(message);
  }
}

export class PaymentIdempotencyConflictError extends ApplicationError {
  override readonly code = 'PAYMENT.IDEMPOTENCY_CONFLICT';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor(idempotencyKey: string) {
    super(
      `Idempotency key "${idempotencyKey}" was already used with a different request payload.`,
    );
  }
}

export class PaymentConcurrencyConflictAppError extends ApplicationError {
  override readonly code = 'PAYMENT.CONCURRENCY_CONFLICT';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor(entity: string, id: string) {
    super(`${entity} "${id}" was modified concurrently. Please retry.`);
  }
}

export class PaymentGatewayNotRegisteredError extends ApplicationError {
  override readonly code = 'PAYMENT.GATEWAY_NOT_REGISTERED';
  override readonly category: ErrorCategory =
    ERROR_CATEGORY.DEPENDENCY_UNAVAILABLE;

  constructor(provider: string) {
    super(
      `No payment gateway adapter is registered for provider "${provider}".`,
    );
  }
}

export class PaymentCallbackInvalidError extends ApplicationError {
  override readonly code = 'PAYMENT.CALLBACK_INVALID';
  override readonly category: ErrorCategory = ERROR_CATEGORY.VALIDATION;

  constructor(message = 'Payment callback payload or signature is invalid.') {
    super(message);
  }
}

export class PaymentActiveConflictError extends ApplicationError {
  override readonly code = 'PAYMENT.ACTIVE_PAYMENT_EXISTS';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor(orderId: string) {
    super(`Order "${orderId}" already has an active or settled payment.`);
  }
}

export class PaymentCredentialUnavailableError extends ApplicationError {
  override readonly code = 'PAYMENT.CREDENTIAL_UNAVAILABLE';
  override readonly category: ErrorCategory =
    ERROR_CATEGORY.DEPENDENCY_UNAVAILABLE;

  constructor() {
    super(
      'Payment gateway credentials are not configured for the selected merchant account.',
    );
  }
}

export class PaymentReconciliationRequiredError extends ApplicationError {
  override readonly code = 'PAYMENT.RECONCILIATION_REQUIRED';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor(paymentId: string) {
    super(
      `Payment "${paymentId}" has an unresolved UNKNOWN gateway outcome and requires reconciliation before retrying or rerouting.`,
    );
  }
}

export class PaymentInitiationInProgressError extends ApplicationError {
  override readonly code = 'PAYMENT.INITIATION_IN_PROGRESS';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor(idempotencyKey: string) {
    super(
      `Payment initiation for idempotency key "${idempotencyKey}" is currently in progress. Retry or poll the payment status shortly.`,
    );
  }
}

export class PaymentInitiationReplayExpiredError extends ApplicationError {
  override readonly code = 'PAYMENT.IDEMPOTENCY_REPLAY_EXPIRED';
  override readonly category: ErrorCategory = ERROR_CATEGORY.CONFLICT;

  constructor(idempotencyKey: string) {
    super(
      `Idempotency key "${idempotencyKey}" replay window has expired. Submit a fresh Idempotency-Key to retry an eligible payment.`,
    );
  }
}
