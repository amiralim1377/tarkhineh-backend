import { describe, expect, it } from 'vitest';
import { InvalidCampaignDataError } from '../errors/invalid-campaign-data.error.js';
import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PromotionStateTransitionError } from '../errors/promotion-state-transition.error.js';
import { CAMPAIGN_STATUS } from '../types/campaign-status.type.js';
import { EXECUTION_SCOPE_TYPE } from '../types/execution-scope-type.type.js';
import { PROMOTION_OWNER_TYPE } from '../types/owner-type.type.js';
import { SCHEDULE_STATUS } from '../types/schedule-status.type.js';
import { Campaign } from './campaign.entity.js';

describe('Campaign Entity', () => {
  const createdAt = new Date('2026-07-01T00:00:00.000Z');
  const startsAt = new Date('2026-07-10T00:00:00.000Z');
  const endsAt = new Date('2026-07-20T00:00:00.000Z');

  it('creates organization campaign with selected branches and half-open [startsAt, endsAt) schedule', () => {
    const campaign = Campaign.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'July Campaign',
      description: 'Org wide promotion',
      scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
      selectedBranchIds: ['branch-b', 'branch-a', 'branch-a'],
      startsAt,
      endsAt,
      status: 'ENABLED',
      createdByUserId: 'user-1',
      now: createdAt,
    });

    expect(campaign.status).toBe(CAMPAIGN_STATUS.ENABLED);
    expect(campaign.scope.selectedBranchIds).toEqual(['branch-a', 'branch-b']);
    expect(campaign.coversBranch('branch-a')).toBe(true);
    expect(campaign.coversBranch('branch-c')).toBe(false);

    expect(
      campaign.deriveScheduleStatusAt(new Date('2026-07-09T23:59:59.999Z')),
    ).toBe(SCHEDULE_STATUS.NOT_STARTED);
    expect(campaign.deriveScheduleStatusAt(startsAt)).toBe(
      SCHEDULE_STATUS.ACTIVE,
    );
    expect(campaign.isOperationalAt(startsAt)).toBe(true);
    expect(
      campaign.deriveScheduleStatusAt(new Date('2026-07-19T23:59:59.999Z')),
    ).toBe(SCHEDULE_STATUS.ACTIVE);
    expect(campaign.deriveScheduleStatusAt(endsAt)).toBe(
      SCHEDULE_STATUS.EXPIRED,
    );
    expect(campaign.isOperationalAt(endsAt)).toBe(false);
  });

  it('rejects branch campaigns that try to expand scope beyond their own branch', () => {
    expect(() =>
      Campaign.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: 'branch-1',
        name: 'Branch Escalation',
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt,
        endsAt,
      }),
    ).toThrow(InvalidPromotionDataError);

    expect(() =>
      Campaign.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.BRANCH,
        ownerBranchId: 'branch-1',
        name: 'Other Branch',
        scopeType: EXECUTION_SCOPE_TYPE.SELECTED_BRANCHES,
        selectedBranchIds: ['branch-2'],
        startsAt,
        endsAt,
      }),
    ).toThrow(InvalidPromotionDataError);
  });

  it('rejects invalid date range where endsAt <= startsAt', () => {
    expect(() =>
      Campaign.create({
        organizationId: 'org-1',
        ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
        name: 'Zero window',
        scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
        startsAt,
        endsAt: startsAt,
      }),
    ).toThrow(InvalidPromotionDataError);
  });

  it('enforces lifecycle state transitions and locks archived campaigns', () => {
    const campaign = Campaign.create({
      organizationId: 'org-1',
      ownerType: PROMOTION_OWNER_TYPE.ORGANIZATION,
      name: 'Lifecycle Test',
      scopeType: EXECUTION_SCOPE_TYPE.ALL_ORGANIZATION_BRANCHES,
      startsAt,
      endsAt,
      now: createdAt,
    });

    expect(campaign.status).toBe(CAMPAIGN_STATUS.DRAFT);
    expect(campaign.isOperationalAt(startsAt)).toBe(false);

    expect(() => campaign.pause(startsAt)).toThrow(
      PromotionStateTransitionError,
    );

    campaign.enable(startsAt);
    expect(campaign.isOperationalAt(startsAt)).toBe(true);

    campaign.pause(new Date('2026-07-11T00:00:00.000Z'));
    expect(campaign.isOperationalAt(new Date('2026-07-11T00:00:00.000Z'))).toBe(
      false,
    );

    campaign.archive(new Date('2026-07-12T00:00:00.000Z'));
    expect(campaign.isArchived()).toBe(true);
    expect(() => campaign.enable(startsAt)).toThrow(
      PromotionStateTransitionError,
    );
    expect(() =>
      campaign.update({ name: 'After Archive', now: startsAt }),
    ).toThrow(InvalidCampaignDataError);
  });
});
