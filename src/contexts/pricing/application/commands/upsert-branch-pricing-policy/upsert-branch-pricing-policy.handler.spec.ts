import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../../shared/application/ports/logger.port.js';
import { BranchPricingPolicy } from '../../../domain/entities/branch-pricing-policy.entity.js';
import { CHARGE_APPLICABILITY } from '../../../domain/types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../../../domain/types/charge-type.type.js';
import { ROUNDING_MODE } from '../../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../../domain/types/tax-calculation-basis.type.js';
import { BranchPricingPolicyConcurrencyConflictError } from '../../errors/branch-pricing-policy-concurrency-conflict.error.js';
import { PricingBranchNotFoundError } from '../../errors/pricing-branch-not-found.error.js';
import { PricingForbiddenError } from '../../errors/pricing-forbidden.error.js';
import type { BranchPricingPolicyRepository } from '../../ports/branch-pricing-policy.repository.port.js';
import type { PricingMenuReadPort } from '../../ports/pricing-menu-read.port.js';
import type { PricingPolicyAuthorizationPort } from '../../ports/pricing-policy-authorization.port.js';
import { UpsertBranchPricingPolicyCommand } from './upsert-branch-pricing-policy.command.js';
import { UpsertBranchPricingPolicyHandler } from './upsert-branch-pricing-policy.handler.js';

describe('UpsertBranchPricingPolicyHandler', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  const clock: Clock = { now: () => now };
  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  function createSut() {
    const authorizationPort: PricingPolicyAuthorizationPort = {
      canReadBranchPricingPolicy: vi.fn(),
      canManageBranchPricingPolicy: vi.fn().mockResolvedValue(true),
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
      save: vi.fn().mockResolvedValue(undefined),
      update: vi.fn().mockResolvedValue(undefined),
    };

    const handler = new UpsertBranchPricingPolicyHandler(
      authorizationPort,
      menuReadPort,
      policyRepository,
      clock,
      logger,
    );

    return { handler, authorizationPort, menuReadPort, policyRepository };
  }

  it('rejects unauthorized actors', async () => {
    const { handler, authorizationPort } = createSut();
    vi.mocked(
      authorizationPort.canManageBranchPricingPolicy,
    ).mockResolvedValue(false);

    await expect(
      handler.execute(
        new UpsertBranchPricingPolicyCommand({
          actorUserId: 'user-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          taxRateBps: 900,
          taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
          roundingMode: ROUNDING_MODE.HALF_UP,
          chargeRules: [],
        }),
      ),
    ).rejects.toThrow(PricingForbiddenError);
  });

  it('rejects when branch does not belong to organization', async () => {
    const { handler, menuReadPort } = createSut();
    vi.mocked(menuReadPort.findBranchSummary).mockResolvedValue({
      branchId: 'branch-1',
      organizationId: 'other-org',
      isOrganizationActive: true,
      isBranchActive: true,
    });

    await expect(
      handler.execute(
        new UpsertBranchPricingPolicyCommand({
          actorUserId: 'user-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          taxRateBps: 900,
          taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
          roundingMode: ROUNDING_MODE.HALF_UP,
          chargeRules: [],
        }),
      ),
    ).rejects.toThrow(PricingBranchNotFoundError);
  });

  it('creates a new policy when none exists and updates existing policy with version check', async () => {
    const { handler, policyRepository } = createSut();

    const created = await handler.execute(
      new UpsertBranchPricingPolicyCommand({
        actorUserId: 'user-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 900,
        taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
        roundingMode: ROUNDING_MODE.HALF_UP,
        chargeRules: [
          {
            code: 'PACKAGING',
            type: CHARGE_TYPE.PACKAGING,
            label: 'Packaging',
            amountInToman: 12_000,
            applicability: CHARGE_APPLICABILITY.ALWAYS,
            taxable: false,
            isEnabled: true,
          },
        ],
      }),
    );

    expect(policyRepository.save).toHaveBeenCalledTimes(1);
    expect(created.isConfigured).toBe(true);
    expect(created.taxRateBps).toBe(900);

    const existing = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 500,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      now,
    });

    vi.mocked(policyRepository.findByOrganizationAndBranchId)
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(
        BranchPricingPolicy.reconstitute({
          id: existing.id,
          organizationId: 'org-1',
          branchId: 'branch-1',
          currency: 'TOMAN',
          taxRateBps: 1000,
          taxCalculationBasis: TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
          roundingMode: ROUNDING_MODE.HALF_EVEN,
          chargeRules: [],
          version: 2,
          createdAt: now,
          updatedAt: now,
        }),
      );

    const updated = await handler.execute(
      new UpsertBranchPricingPolicyCommand({
        actorUserId: 'user-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        taxRateBps: 1000,
        taxCalculationBasis: TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
        roundingMode: ROUNDING_MODE.HALF_EVEN,
        chargeRules: [],
      }),
    );

    expect(policyRepository.update).toHaveBeenCalledTimes(1);
    expect(updated.version).toBe(2);
    expect(updated.roundingMode).toBe(ROUNDING_MODE.HALF_EVEN);

    vi.mocked(policyRepository.findByOrganizationAndBranchId).mockResolvedValue(
      existing,
    );
    vi.mocked(policyRepository.update).mockRejectedValueOnce(
      new BranchPricingPolicyConcurrencyConflictError('branch-1'),
    );

    await expect(
      handler.execute(
        new UpsertBranchPricingPolicyCommand({
          actorUserId: 'user-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          taxRateBps: 1000,
          taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
          roundingMode: ROUNDING_MODE.HALF_UP,
          chargeRules: [],
        }),
      ),
    ).rejects.toThrow(BranchPricingPolicyConcurrencyConflictError);
  });
});
