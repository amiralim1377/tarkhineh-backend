import type { Campaign } from '../entities/campaign.entity.js';
import type { Promotion } from '../entities/promotion.entity.js';
import { CampaignPromotionIncompatibilityError } from '../errors/campaign-promotion-incompatibility.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';

export class CampaignPromotionCompatibilityPolicy {
  static assertCompatible(campaign: Campaign, promotion: Promotion): void {
    if (campaign.isArchived()) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_ARCHIVED,
        'Archived campaigns cannot host or attach promotions.',
      );
    }

    if (promotion.isArchived()) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_ARCHIVED,
        'Archived promotions cannot be attached to a campaign.',
      );
    }

    if (campaign.organizationId !== promotion.organizationId) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_ORGANIZATION_MISMATCH,
        'Campaign and promotion must belong to the same organization.',
      );
    }

    if (campaign.ownerType === PROMOTION_OWNER_TYPE.BRANCH) {
      if (
        promotion.ownerType !== PROMOTION_OWNER_TYPE.BRANCH ||
        promotion.ownerBranchId !== campaign.ownerBranchId
      ) {
        throw new CampaignPromotionIncompatibilityError(
          PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_OWNERSHIP_MISMATCH,
          'A branch campaign can only host promotions owned by that same branch.',
        );
      }
    } else if (promotion.ownerType !== PROMOTION_OWNER_TYPE.ORGANIZATION) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_OWNERSHIP_MISMATCH,
        'An organization campaign can only host organization-owned promotions.',
      );
    }

    if (!promotion.scope.isSubsetOf(campaign.scope)) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_SCOPE_MISMATCH,
        'Promotion execution scope cannot be broader than its parent campaign scope.',
      );
    }

    if (!promotion.schedule.isContainedWithin(campaign.schedule)) {
      throw new CampaignPromotionIncompatibilityError(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_SCHEDULE_MISMATCH,
        'Promotion validity schedule must be contained within its parent campaign validity schedule.',
      );
    }
  }
}
