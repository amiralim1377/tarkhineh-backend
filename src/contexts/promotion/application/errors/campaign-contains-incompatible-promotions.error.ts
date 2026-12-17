import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class CampaignContainsIncompatiblePromotionsError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.CAMPAIGN_CONTAINS_INCOMPATIBLE_PROMOTIONS;

  constructor(campaignId: string, promotionId: string, reason: string) {
    super(
      `Campaign "${campaignId}" cannot be updated because attached promotion "${promotionId}" would become incompatible: ${reason}`,
      { params: { campaignId, promotionId } },
    );
  }
}
