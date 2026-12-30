import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import {
  PAYMENT_ERROR_CODE,
  type PaymentErrorCode,
} from './payment-error-code.js';

export class InvalidPaymentDataError extends DomainError {
  override readonly code: PaymentErrorCode;

  constructor(code: PaymentErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export class PaymentCalculationOverflowError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.CALCULATION_OVERFLOW;

  constructor(fieldName: string) {
    super(`Payment monetary calculation overflowed for "${fieldName}".`, {
      params: { field: fieldName },
    });
  }
}

export class PaymentStateTransitionNotAllowedError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.STATE_TRANSITION_NOT_ALLOWED;

  constructor(fromStatus: string, toStatus: string, reason?: string) {
    super(
      reason ??
        `Payment cannot transition from "${fromStatus}" to "${toStatus}".`,
      { params: { fromStatus, toStatus } },
    );
  }
}

export class PaymentAttemptBlockedError extends DomainError {
  override readonly code =
    PAYMENT_ERROR_CODE.ATTEMPT_BLOCKED_BY_ACTIVE_OR_UNKNOWN;

  constructor(paymentId: string, blockingStatus: string) {
    super(
      `Payment "${paymentId}" cannot start a new attempt while an attempt is in "${blockingStatus}" state.`,
      { params: { blockingStatus } },
    );
  }
}

export class PaymentAlreadySettledError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.PAYMENT_ALREADY_SETTLED;

  constructor(paymentId: string) {
    super(`Payment "${paymentId}" is already settled.`);
  }
}

export class PaymentExpiredError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.PAYMENT_EXPIRED;

  constructor(paymentId: string) {
    super(`Payment "${paymentId}" has expired.`);
  }
}

export class PaymentSettlementMismatchError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.SETTLEMENT_MISMATCH;

  constructor(message: string) {
    super(message);
  }
}

export class RefundExceedsRefundableAmountError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.REFUND_EXCEEDS_REFUNDABLE_AMOUNT;

  constructor(requestedInToman: number, remainingInToman: number) {
    super(
      `Requested refund amount (${requestedInToman} Toman) exceeds remaining refundable amount (${remainingInToman} Toman).`,
      {
        params: {
          requestedInToman,
          remainingInToman,
        },
      },
    );
  }
}

export class RefundApprovalRequiredError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.REFUND_APPROVAL_REQUIRED;

  constructor(refundId: string) {
    super(
      `Refund "${refundId}" requires approval by an authorized organization manager before execution.`,
    );
  }
}

export class RefundStateTransitionNotAllowedError extends DomainError {
  override readonly code =
    PAYMENT_ERROR_CODE.REFUND_STATE_TRANSITION_NOT_ALLOWED;

  constructor(fromStatus: string, toStatus: string, reason?: string) {
    super(
      reason ??
        `Refund cannot transition from "${fromStatus}" to "${toStatus}".`,
      { params: { fromStatus, toStatus } },
    );
  }
}

export class RoutingNoEligibleGatewayError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.ROUTING_NO_ELIGIBLE_GATEWAY;

  constructor(message: string) {
    super(message);
  }
}

export class MerchantAccountCredentialRefLockedError extends DomainError {
  override readonly code =
    PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_CREDENTIAL_REF_LOCKED;

  constructor(merchantAccountId: string) {
    super(
      `MerchantAccount "${merchantAccountId}" already has recorded payment attempts or refunds; credentialSecretRef cannot be mutated in place. Rotate keys inside the referenced env secret or create a replacement MerchantAccount.`,
    );
  }
}

export class RoutingOptionNotAllowedError extends DomainError {
  override readonly code = PAYMENT_ERROR_CODE.ROUTING_OPTION_NOT_ALLOWED;

  constructor(message: string) {
    super(message);
  }
}
