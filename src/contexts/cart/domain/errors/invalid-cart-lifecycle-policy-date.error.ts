import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { CART_ERROR_CODE } from './cart.error.js';

export type CartLifecyclePolicyDateField = 'now' | 'lastActivityAt';

export class InvalidCartLifecyclePolicyDateDomainError extends DomainError {
  override readonly code = CART_ERROR_CODE.LIFECYCLE_POLICY_DATE_INVALID;

  constructor(field: CartLifecyclePolicyDateField) {
    super('Cart lifecycle policy received an invalid date.', {
      metadata: {
        field,
      },
    });
  }
}
