import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../../shared/application/ports/clock.port.js';
import { BranchPricingPolicy } from '../../../domain/entities/branch-pricing-policy.entity.js';
import { ROUNDING_MODE } from '../../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../../domain/types/tax-calculation-basis.type.js';
import { PricingForbiddenError } from '../../errors/pricing-forbidden.error.js';
import type { BranchPricingPolicyRepository } from '../../ports/branch-pricing-policy.repository.port.js';
import type { PricingMenuReadPort } from '../../ports/pricing-menu-read.port.js';
import type { PricingPolicyAuthorizationPort } from '../../ports/pricing-policy-authorization.port.js';
import { GetBranchPricingPolicyHandler } from './get-branch-pricing-policy.handler.js';
import { GetBranchPricingPolicyQuery } from './get-branch-pricing-policy.query.js';

describe('GetBranchPricingPolicyHandler', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  const clock: Clock = { now: () => now };

  it('returns unconfigured zero-baseline when no policy is saved and returns persisted policy when saved', async () => {
    const authorizationPort: PricingPolicyAuthorizationPort = {
      canReadBranchPricingPolicy: vi.fn().mockResolvedValue(true),
      canManageBranchPricingPolicy: vi.fn(),
    };
    const menuReadPort: PricingMenuReadPort = {
      findOfferingsByIds: vi.fn(),
      findBranchSummary: vi.fn().mockResolvedValue({
        branchId: 'branch-1',
        organizationId: 'org-1',
        isOrganizationActive: true,
        isBranchActive: true,
      }),
    };
    const policyRepository: BranchPricingPolicyRepository = {
      findByBranchId: vi.fn(),
      findByOrganizationAndBranchId: vi.fn().mockResolvedValue(null),
      save: vi.fn(),
      update: vi.fn(),
    };

    const handler = new GetBranchPricingPolicyHandler(
      authorizationPort,
      menuReadPort,
      policyRepository,
      clock,
    );

    const baseline = await handler.execute(
      new GetBranchPricingPolicyQuery({
        actorUserId: 'user-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
      }),
    );

    expect(baseline.isConfigured).toBe(false);
    expect(baseline.id).toBeNull();
    expect(baseline.taxRateBps).toBe(0);

    const saved = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      now,
    });
    vi.mocked(policyRepository.findByOrganizationAndBranchId).mockResolvedValue(
      saved,
    );

    const configured = await handler.execute(
      new GetBranchPricingPolicyQuery({
        actorUserId: 'user-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
      }),
    );

    expect(configured.isConfigured).toBe(true);
    expect(configured.id).toBe(saved.id);
    expect(configured.taxRateBps).toBe(900);

    vi.mocked(authorizationPort.canReadBranchPricingPolicy).mockResolvedValue(
      false,
    );
    await expect(
      handler.execute(
        new GetBranchPricingPolicyQuery({
          actorUserId: 'user-2',
          organizationId: 'org-1',
          branchId: 'branch-1',
        }),
      ),
    ).rejects.toThrow(PricingForbiddenError);
  });
});
