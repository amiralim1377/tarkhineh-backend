import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ERROR_CODE } from './cart.error.js';

export class CartCannotConvertEmptyDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_ERROR_CODE.CANNOT_CONVERT_EMPTY;

  constructor() {
    super('An empty cart cannot be converted into an order.');
  }
}
