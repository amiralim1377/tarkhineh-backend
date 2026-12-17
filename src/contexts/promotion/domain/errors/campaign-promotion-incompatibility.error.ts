import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import type { PromotionErrorCode } from './promotion-error-code.js';

export class CampaignPromotionIncompatibilityError extends DomainError {
  override readonly code: PromotionErrorCode;

  constructor(code: PromotionErrorCode, internalMessage: string) {
    super(internalMessage);
    this.code = code;
  }
}
