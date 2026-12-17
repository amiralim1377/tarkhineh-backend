import { describe, expect, it } from 'vitest';
import { Campaign } from '../entities/campaign.entity.js';
import { Promotion } from '../entities/promotion.entity.js';
import { CampaignPromotionIncompatibilityError } from '../errors/campaign-promotion-incompatibility.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import { PROMOTION_ACTIVATION_MODE } from '../types/activation-mode.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../types/discount-target-type.type.js';
import { EXECUTION_SCOPE_TYPE } from '../types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';
import { STACKING_MODE } from '../types/stacking-mode.type.js';
import { CampaignPromotionCompatibilityPolicy } from './campaign-promotion-compatibility.policy.js';

describe('CampaignPromotionCompatibilityPolicy', () => {
  const cStart = new Date('2026-07-01T00:00:00.000Z');
  const cEnd = new Date('2026-07-31T00:00:00.000Z');

  it('allows an organization promotion with a narrower branch scope and narrower schedule inside an org campaign', () => {
    const campaign = Campaign.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'July Org Campaign',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['b1', 'b2', 'b3'],
      startsAt: cStart,
      endsAt: cEnd,
    });

    const promotion = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Selected Subset',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['b1', 'b2'],
      startsAt: new Date('2026-07-05T00:00:00.000Z'),
      endsAt: new Date('2026-07-20T00:00:00.000Z'),
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    expect(() =>
      CampaignPromotionCompatibilityPolicy.assertCompatible(
        campaign,
        promotion,
      ),
    ).not.toThrow();
  });

  it('rejects a promotion whose schedule exceeds the parent campaign window', () => {
    const campaign = Campaign.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Org Campaign',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: cStart,
      endsAt: cEnd,
    });

    const promotion = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Too Long',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: cStart,
      endsAt: new Date('2026-08-05T00:00:00.000Z'),
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    try {
      CampaignPromotionCompatibilityPolicy.assertCompatible(
        campaign,
        promotion,
      );
      expect.fail('Expected compatibility failure');
    } catch (error) {
      expect(error).toBeInstanceOf(CampaignPromotionIncompatibilityError);
      expect((error as CampaignPromotionIncompatibilityError).code).toBe(
        PROMOTION_ERROR_CODE.CAMPAIGN_COMPATIBILITY_SCHEDULE_MISMATCH,
      );
    }
  });

  it('rejects a promotion whose branch scope is broader than its campaign or from another branch/org', () => {
    const orgCampaign = Campaign.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Two Branches',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['b1', 'b2'],
      startsAt: cStart,
      endsAt: cEnd,
    });

    const widerPromo = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'All Branches',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: cStart,
      endsAt: cEnd,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    expect(() =>
      CampaignPromotionCompatibilityPolicy.assertCompatible(
        orgCampaign,
        widerPromo,
      ),
    ).toThrow(CampaignPromotionIncompatibilityError);

    const branchCampaign = Campaign.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.BRANCH,
      ownerBranchId: 'b1',
      name: 'Branch 1 Campaign',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['b1'],
      startsAt: cStart,
      endsAt: cEnd,
    });

    const branchBPromo = Promotion.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.BRANCH,
      ownerBranchId: 'b2',
      name: 'Branch 2 Promo',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['b2'],
      startsAt: cStart,
      endsAt: cEnd,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
    });

    expect(() =>
      CampaignPromotionCompatibilityPolicy.assertCompatible(
        branchCampaign,
        branchBPromo,
      ),
    ).toThrow(CampaignPromotionIncompatibilityError);
  });
});
