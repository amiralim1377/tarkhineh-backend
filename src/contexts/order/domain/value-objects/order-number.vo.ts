import { randomBytes } from 'node:crypto';

import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import { assertValidOrderTimestamp } from './order-validation.helper.js';

const ORDER_NUMBER_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const ORDER_NUMBER_SUFFIX_LENGTH = 8;
const ORDER_NUMBER_REGEX = /^ORD-(\d{4})(\d{2})(\d{2})-[2-9A-HJ-NP-Z]{8}$/;

export class OrderNumber {
  private constructor(public readonly value: string) {}

  static generate(now: Date = new Date()): OrderNumber {
    const validatedDate = assertValidOrderTimestamp(now, 'orderNumberDate');
    const year = String(validatedDate.getUTCFullYear()).padStart(4, '0');
    const month = String(validatedDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(validatedDate.getUTCDate()).padStart(2, '0');
    const bytes = randomBytes(ORDER_NUMBER_SUFFIX_LENGTH);

    let suffix = '';
    for (let index = 0; index < ORDER_NUMBER_SUFFIX_LENGTH; index += 1) {
      suffix += ORDER_NUMBER_ALPHABET[bytes[index]! % ORDER_NUMBER_ALPHABET.length];
    }

    return new OrderNumber(`ORD-${year}${month}${day}-${suffix}`);
  }

  static fromString(value: string): OrderNumber {
    if (typeof value !== 'string') {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ORDER_NUMBER_INVALID,
        'Order number must be a string.',
      );
    }

    const normalized = value.trim().toUpperCase();
    const match = ORDER_NUMBER_REGEX.exec(normalized);
    if (!match) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ORDER_NUMBER_INVALID,
        `Invalid order number "${value}".`,
      );
    }

    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ORDER_NUMBER_INVALID,
        `Invalid date segment in order number "${value}".`,
      );
    }

    return new OrderNumber(normalized);
  }

  equals(other: OrderNumber): boolean {
    return other instanceof OrderNumber && this.value === other.value;
  }
}
