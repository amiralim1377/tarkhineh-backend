import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { PROMOTION_ERROR_CODE } from './promotion-error-code.js';

export class CouponUsageLimitExceededError extends DomainError {
  override readonly code = PROMOTION_ERROR_CODE.COUPON_USAGE_LIMIT_EXCEEDED;

  constructor(internalMessage: string = 'Coupon usage limit has been exceeded.') {
    super(internalMessage);
  }
}
