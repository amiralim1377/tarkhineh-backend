import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import {
  ORDER_ERROR_CODE,
  type OrderErrorCode,
} from '../errors/order-error-code.js';

export function normalizeRequiredOrderText(
  value: string,
  code: OrderErrorCode,
  fieldLabel: string,
  maxLength?: number,
): string {
  if (typeof value !== 'string') {
    throw new InvalidOrderDataError(code, `${fieldLabel} is required.`);
  }

  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new InvalidOrderDataError(code, `${fieldLabel} is required.`);
  }

  if (maxLength !== undefined && normalized.length > maxLength) {
    throw new InvalidOrderDataError(
      ORDER_ERROR_CODE.INVALID_DATA,
      `${fieldLabel} exceeds maximum length of ${maxLength} characters.`,
    );
  }

  return normalized;
}

export function normalizeOptionalOrderText(
  value: string | null | undefined,
  fieldLabel: string,
  maxLength?: number,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new InvalidOrderDataError(
      ORDER_ERROR_CODE.INVALID_DATA,
      `${fieldLabel} must be a string.`,
    );
  }

  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }

  if (maxLength !== undefined && normalized.length > maxLength) {
    throw new InvalidOrderDataError(
      ORDER_ERROR_CODE.INVALID_DATA,
      `${fieldLabel} exceeds maximum length of ${maxLength} characters.`,
    );
  }

  return normalized;
}

export function assertValidOrderTimestamp(
  value: Date,
  fieldLabel: string,
): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new InvalidOrderDataError(
      ORDER_ERROR_CODE.TIMESTAMP_INVALID,
      `${fieldLabel} must be a valid Date.`,
    );
  }

  return new Date(value.getTime());
}

export function assertSafeNonNegativeOrderInt(
  value: number,
  fieldLabel: string,
  code: OrderErrorCode = ORDER_ERROR_CODE.INVALID_DATA,
): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new InvalidOrderDataError(
      code,
      `${fieldLabel} must be a non-negative safe integer.`,
    );
  }

  return value;
}
