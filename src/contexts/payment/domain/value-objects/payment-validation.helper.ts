import type { PaymentErrorCode } from '../errors/payment-error-code.js';
import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';

export function normalizeRequiredPaymentText(
  value: unknown,
  fieldName: string,
  maxLength = 255,
  code: PaymentErrorCode = PAYMENT_ERROR_CODE.INVALID_DATA,
): string {
  if (typeof value !== 'string') {
    throw new InvalidPaymentDataError(code, `${fieldName} must be a string.`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new InvalidPaymentDataError(code, `${fieldName} cannot be empty.`);
  }

  if (trimmed.length > maxLength) {
    throw new InvalidPaymentDataError(
      code,
      `${fieldName} cannot exceed ${maxLength} characters.`,
    );
  }

  return trimmed;
}

export function normalizeOptionalPaymentText(
  value: unknown,
  fieldName: string,
  maxLength = 512,
  code: PaymentErrorCode = PAYMENT_ERROR_CODE.INVALID_DATA,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new InvalidPaymentDataError(code, `${fieldName} must be a string.`);
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length > maxLength) {
    throw new InvalidPaymentDataError(
      code,
      `${fieldName} cannot exceed ${maxLength} characters.`,
    );
  }

  return trimmed;
}

export function sanitizeProviderText(
  value: string | null | undefined,
  maxLength = 255,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  let stripped = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    stripped += code <= 0x1f || code === 0x7f ? ' ' : ch;
  }
  stripped = stripped.replaceAll(/\s+/g, ' ').trim();

  if (stripped.length === 0) {
    return null;
  }

  return stripped.length > maxLength ? stripped.slice(0, maxLength) : stripped;
}

export function assertValidPaymentTimestamp(
  value: unknown,
  fieldName: string,
): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidPaymentDataError(
      PAYMENT_ERROR_CODE.TIMESTAMP_INVALID,
      `${fieldName} must be a valid Date.`,
    );
  }

  return new Date(value.getTime());
}

export function assertPositiveVersion(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 1
  ) {
    throw new InvalidPaymentDataError(
      PAYMENT_ERROR_CODE.VERSION_INVALID,
      'Version must be a positive safe integer.',
    );
  }

  return value;
}
