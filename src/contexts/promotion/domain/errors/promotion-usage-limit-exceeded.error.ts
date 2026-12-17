import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { PROMOTION_ERROR_CODE } from './promotion-error-code.js';

export class PromotionUsageLimitExceededError extends DomainError {
  override readonly code = PROMOTION_ERROR_CODE.PROMOTION_USAGE_LIMIT_EXCEEDED;

  constructor(
    internalMessage: string = 'Promotion application usage limit has been exceeded.',
  ) {
    super(internalMessage);
  }
}
