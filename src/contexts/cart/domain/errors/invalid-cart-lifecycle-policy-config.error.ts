import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { CART_ERROR_CODE } from './cart.error.js';

export type CartLifecyclePolicyConfigErrorReason =
  | 'CONFIG_INVALID'
  | 'ABANDONMENT_THRESHOLD_INVALID'
  | 'EXPIRATION_THRESHOLD_INVALID'
  | 'EXPIRATION_MUST_EXCEED_ABANDONMENT';

export class InvalidCartLifecyclePolicyConfigDomainError extends DomainError {
  override readonly code = CART_ERROR_CODE.LIFECYCLE_POLICY_CONFIG_INVALID;

  constructor(reason: CartLifecyclePolicyConfigErrorReason) {
    super('Cart lifecycle policy configuration is invalid.', {
      metadata: {
        reason,
      },
    });
  }
}
