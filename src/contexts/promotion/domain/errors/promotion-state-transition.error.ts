import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { PROMOTION_ERROR_CODE } from './promotion-error-code.js';

export class PromotionStateTransitionError extends DomainError {
  override readonly code = PROMOTION_ERROR_CODE.STATE_TRANSITION_INVALID;

  constructor(internalMessage: string) {
    super(internalMessage);
  }
}
