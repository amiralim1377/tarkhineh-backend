import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import { Campaign } from '../../domain/entities/campaign.js';
import { Coupon } from '../../domain/entities/coupon.js';
import { Promotion } from '../../domain/entities/promotion.js';
import { CampaignPromotionIncompatibilityError } from '../../domain/errors/campaign-promotion-incompatibility.error.js';
import { CAMPAIGN_STATUS } from '../../domain/types/campaign-status.type.js';
import { PROMOTION_ACTIVATION_MODE } from '../../domain/types/activation-mode.type.js';
import { DISCOUNT_EFFECT_TYPE } from '../../domain/types/discount-effect-type.type.js';
import { DISCOUNT_TARGET_TYPE } from '../../domain/types/discount-target-type.type.js';
import { EXECUTION_SCOPE_TYPE } from '../../domain/types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../../domain/types/owner-type.type.js';
import { STACKING_MODE } from '../../domain/types/stacking-mode.type.js';
import { CampaignContainsIncompatiblePromotionsError } from '../errors/campaign-contains-incompatible-promotions.error.js';
import { PromotionForbiddenError } from '../errors/promotion-forbidden.error.js';
import { PromotionHasCouponsError } from '../errors/promotion-has-coupons.error.js';
import type { CampaignRepository } from '../ports/campaign.repository.port.js';
import type { CouponRepository } from '../ports/coupon.repository.port.js';
import type { PromotionAuthorizationPort } from '../ports/promotion-authorization.port.js';
import type { PromotionMenuReadPort } from '../ports/promotion-menu-read.port.js';
import type { PromotionOrganizationReadPort } from '../ports/promotion-organization-read.port.js';
import type {
  PromotionUnitOfWork,
  PromotionUnitOfWorkContext,
} from '../ports/promotion-unit-of-work.port.js';
import type { PromotionRepository } from '../ports/promotion.repository.port.js';
import { PromotionScopeAndTargetValidatorService } from '../services/promotion-scope-and-target-validator.service.js';
import { AttachPromotionToCampaignCommand } from './attach-promotion-to-campaign/attach-promotion-to-campaign.command.js';
import { AttachPromotionToCampaignHandler } from './attach-promotion-to-campaign/attach-promotion-to-campaign.handler.js';
import { CreateCouponCommand } from './create-coupon/create-coupon.command.js';
import { CreateCouponHandler } from './create-coupon/create-coupon.handler.js';
import { UpdateCampaignCommand } from './update-campaign/update-campaign.command.js';
import { UpdateCampaignHandler } from './update-campaign/update-campaign.handler.js';
import { UpdatePromotionCommand } from './update-promotion/update-promotion.command.js';
import { UpdatePromotionHandler } from './update-promotion/update-promotion.handler.js';

describe('Promotion Command Handlers Invariants & Authorization', () => {
  const now = new Date('2026-07-10T10:00:00.000Z');
  const start = new Date('2026-07-01T00:00:00.000Z');
  const end = new Date('2026-07-31T00:00:00.000Z');
  const clock: Clock = { now: () => now };
  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  function createDeps() {
    const authPort: PromotionAuthorizationPort = {
      canReadResource: vi.fn().mockResolvedValue(true),
      canManageResource: vi.fn().mockResolvedValue(true),
    };
    const campaignRepo: CampaignRepository = {
      save: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn().mockResolvedValue(null),
      findByIds: vi.fn().mockResolvedValue(new Map()),
      findPage: vi.fn(),
    };
    const promotionRepo: PromotionRepository = {
      save: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn().mockResolvedValue(null),
      findByIds: vi.fn().mockResolvedValue(new Map()),
      findAttachedToCampaign: vi.fn().mockResolvedValue([]),
      findActiveAutomaticCandidatesForBranch: vi.fn().mockResolvedValue([]),
      findPage: vi.fn(),
    };
    const couponRepo: CouponRepository = {
      save: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn().mockResolvedValue(null),
      findByPromotionId: vi.fn().mockResolvedValue([]),
      findMatchingCodesForBranch: vi.fn().mockResolvedValue([]),
      findPage: vi.fn(),
    };
    const orgReadPort: PromotionOrganizationReadPort = {
      findOrganizationById: vi.fn().mockResolvedValue({
        id: 'org-1',
        name: 'Tarkhineh',
        status: 'ACTIVE',
      }),
      findBranchById: vi.fn().mockResolvedValue({
        id: 'branch-1',
        organizationId: 'org-1',
        status: 'ACTIVE',
        timeZoneId: 'Asia/Tehran',
      }),
      findBranchesByOrganizationAndIds: vi.fn().mockResolvedValue(
        new Map([
          [
            'branch-1',
            {
              id: 'branch-1',
              organizationId: 'org-1',
              status: 'ACTIVE',
              timeZoneId: 'Asia/Tehran',
            },
          ],
          [
            'branch-2',
            {
              id: 'branch-2',
              organizationId: 'org-1',
              status: 'ACTIVE',
              timeZoneId: 'Asia/Tehran',
            },
          ],
        ]),
      ),
    };
    const menuReadPort: PromotionMenuReadPort = {
      findBranchMenuItemCategories: vi.fn().mockResolvedValue(new Map()),
      findMenuItemsByIds: vi.fn().mockResolvedValue(new Map()),
      findBranchMenuItemsByIds: vi.fn().mockResolvedValue(new Map()),
      findMenuCategoriesByIds: vi.fn().mockResolvedValue(new Map()),
      findBranchMenuCategoriesByIds: vi.fn().mockResolvedValue(new Map()),
    };
    const uowContext: PromotionUnitOfWorkContext = {
      campaignRepository: {
        findAndLockCampaign: (orgId, id) => campaignRepo.findById(orgId, id),
        updateCampaign: (camp) => campaignRepo.update(camp),
      },
      promotionRepository: {
        findAndLockPromotion: (orgId, id) => promotionRepo.findById(orgId, id),
        findAndLockAttachedPromotions: (orgId, campId) =>
          promotionRepo.findAttachedToCampaign(orgId, campId),
        reconcilePromotionCountersFromLedger: (orgId, id) =>
          promotionRepo.findById(orgId, id),
        savePromotion: (promo) => promotionRepo.save(promo),
        updatePromotion: (promo) => promotionRepo.update(promo),
      },
      couponRepository: {
        findAndLockCouponsByPromotionId: (orgId, promoId) =>
          couponRepo.findByPromotionId(orgId, promoId),
        findAndLockCoupon: (orgId, id) => couponRepo.findById(orgId, id),
        reconcileCouponCountersFromLedger: (orgId, id) =>
          couponRepo.findById(orgId, id),
        saveCoupon: (coupon) => couponRepo.save(coupon),
        updateCoupon: (coupon) => couponRepo.update(coupon),
      },
    };
    const unitOfWork: PromotionUnitOfWork = {
      execute: async <T>(work: (ctx: PromotionUnitOfWorkContext) => Promise<T>) =>
        work(uowContext),
    };
    const validator = new PromotionScopeAndTargetValidatorService(
      orgReadPort,
      menuReadPort,
    );

    return {
      authPort,
      campaignRepo,
      promotionRepo,
      couponRepo,
      unitOfWork,
      validator,
    };
  }

  it('prevents UpdateCampaignHandler from shrinking campaign schedule when an attached promotion exceeds the new window', async () => {
    const deps = createDeps();
    const campaign = Campaign.reconstitute({
      id: 'camp-1',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      ownerBranchId: null,
      name: 'July',
      description: null,
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      selectedBranchIds: [],
      startsAt: start,
      endsAt: end,
      status: CAMPAIGN_STATUS.DRAFT,
      version: 1,
      createdByUserId: null,
      createdAt: start,
      updatedAt: start,
    });
    const promo = Promotion.create({
      id: 'promo-1',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      campaignId: 'camp-1',
      name: 'Full July',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    vi.mocked(deps.campaignRepo.findById).mockResolvedValue(campaign);
    vi.mocked(deps.promotionRepo.findAttachedToCampaign).mockResolvedValue([
      promo,
    ]);

    const handler = new UpdateCampaignHandler(
      deps.authPort,
      deps.campaignRepo,
      deps.unitOfWork,
      deps.validator,
      clock,
      logger,
    );

    await expect(
      handler.execute(
        new UpdateCampaignCommand({
          actorUserId: 'user-1',
          organizationId: 'org-1',
          campaignId: 'camp-1',
          endsAt: new Date('2026-07-20T00:00:00.000Z'),
        }),
      ),
    ).rejects.toThrow(CampaignContainsIncompatiblePromotionsError);
    expect(deps.campaignRepo.update).not.toHaveBeenCalled();
  });

  it('forbids AttachPromotionToCampaign when promotion is already attached to another campaign or actor lacks permission on target', async () => {
    const deps = createDeps();
    const campaign = Campaign.reconstitute({
      id: 'camp-2',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      ownerBranchId: null,
      name: 'Target Campaign',
      description: null,
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      selectedBranchIds: [],
      startsAt: start,
      endsAt: end,
      status: CAMPAIGN_STATUS.DRAFT,
      version: 1,
      createdByUserId: null,
      createdAt: start,
      updatedAt: start,
    });
    const promo = Promotion.create({
      id: 'promo-1',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      campaignId: 'camp-1',
      name: 'Already Attached',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    vi.mocked(deps.campaignRepo.findById).mockResolvedValue(campaign);
    vi.mocked(deps.promotionRepo.findById).mockResolvedValue(promo);

    const handler = new AttachPromotionToCampaignHandler(
      deps.authPort,
      deps.campaignRepo,
      deps.promotionRepo,
      deps.unitOfWork,
      clock,
      logger,
    );

    await expect(
      handler.execute(
        new AttachPromotionToCampaignCommand({
          actorUserId: 'user-1',
          organizationId: 'org-1',
          campaignId: 'camp-2',
          promotionId: 'promo-1',
        }),
      ),
    ).rejects.toThrow(CampaignPromotionIncompatibilityError);

    vi.mocked(deps.authPort.canManageResource).mockResolvedValueOnce(true);
    vi.mocked(deps.authPort.canManageResource).mockResolvedValueOnce(false);
    await expect(
      handler.execute(
        new AttachPromotionToCampaignCommand({
          actorUserId: 'branch-mgr',
          organizationId: 'org-1',
          campaignId: 'camp-2',
          promotionId: 'promo-1',
        }),
      ),
    ).rejects.toThrow(PromotionForbiddenError);
  });

  it('prevents UpdatePromotionHandler from switching activationMode to AUTOMATIC while active/paused coupons exist', async () => {
    const deps = createDeps();
    const promo = Promotion.create({
      id: 'promo-1',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Dual Promo',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1000,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });
    const coupon = Coupon.create({
      organizationId: 'org-1',
      promotionId: 'promo-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      code: 'KEEP10',
      now: start,
    });

    vi.mocked(deps.promotionRepo.findById).mockResolvedValue(promo);
    vi.mocked(deps.couponRepo.findByPromotionId).mockResolvedValue([coupon]);

    const handler = new UpdatePromotionHandler(
      deps.authPort,
      deps.promotionRepo,
      deps.unitOfWork,
      deps.validator,
      clock,
      logger,
    );

    await expect(
      handler.execute(
        new UpdatePromotionCommand({
          actorUserId: 'user-1',
          organizationId: 'org-1',
          promotionId: 'promo-1',
          activationMode: PROMOTION_ACTIVATION_MODE.AUTOMATIC,
        }),
      ),
    ).rejects.toThrow(PromotionHasCouponsError);
    expect(deps.promotionRepo.update).not.toHaveBeenCalled();
  });

  it('prevents a branch manager without organization promotion management rights from minting a coupon onto an organization-owned promotion', async () => {
    const deps = createDeps();
    const orgPromo = Promotion.create({
      id: 'promo-org',
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'HQ Only',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt: start,
      endsAt: end,
      activationMode: PROMOTION_ACTIVATION_MODE.COUPON,
      targetType: DISCOUNT_TARGET_TYPE.ORDER,
      effectType: DISCOUNT_EFFECT_TYPE.PERCENTAGE,
      percentageBps: 1500,
      stackingMode: STACKING_MODE.COMBINABLE,
      now: start,
    });

    vi.mocked(deps.promotionRepo.findById).mockResolvedValue(orgPromo);
    vi.mocked(deps.authPort.canManageResource).mockImplementation(
      async ({ ownerBranchId }) => ownerBranchId === 'branch-1',
    );

    const handler = new CreateCouponHandler(
      deps.authPort,
      deps.promotionRepo,
      deps.unitOfWork,
      deps.validator,
      clock,
      logger,
    );

    await expect(
      handler.execute(
        new CreateCouponCommand({
          actorUserId: 'branch-mgr',
          organizationId: 'org-1',
          promotionId: 'promo-org',
          ownerType: PROMOTION_OWNER_TYPE.BRANCH,
          ownerBranchId: 'branch-1',
          branchId: 'branch-1',
          code: 'STEALHQ',
        }),
      ),
    ).rejects.toThrow(PromotionForbiddenError);
    expect(deps.couponRepo.save).not.toHaveBeenCalled();
  });
});
