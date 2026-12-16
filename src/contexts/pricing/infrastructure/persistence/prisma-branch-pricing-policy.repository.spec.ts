import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../../../generated/prisma/client.js';
import { BranchPricingPolicyConcurrencyConflictError } from '../../application/errors/branch-pricing-policy-concurrency-conflict.error.js';
import { BranchPricingPolicy } from '../../domain/entities/branch-pricing-policy.entity.js';
import { CHARGE_APPLICABILITY } from '../../domain/types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../../domain/types/charge-type.type.js';
import { ROUNDING_MODE } from '../../domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../domain/types/tax-calculation-basis.type.js';
import { PrismaBranchPricingPolicyRepository } from './prisma-branch-pricing-policy.repository.js';

describe('PrismaBranchPricingPolicyRepository', () => {
  const now = new Date('2026-12-10T10:00:00.000Z');
  let prisma: {
    branchPricingPolicy: {
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    branchPricingChargeRule: {
      deleteMany: ReturnType<typeof vi.fn>;
      upsert: ReturnType<typeof vi.fn>;
    };
  };
  let repository: PrismaBranchPricingPolicyRepository;

  beforeEach(() => {
    prisma = {
      branchPricingPolicy: {
        findUnique: vi.fn(),
        create: vi.fn(),
        updateMany: vi.fn(),
      },
      branchPricingChargeRule: {
        deleteMany: vi.fn(),
        upsert: vi.fn(),
      },
    };
    repository = new PrismaBranchPricingPolicyRepository(prisma as never);
  });

  it('maps persisted BigInt charge amounts back into domain BranchPricingPolicy', async () => {
    prisma.branchPricingPolicy.findUnique.mockResolvedValue({
      id: 'policy-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      currency: 'TOMAN',
      taxRateBps: 900,
      taxCalculationBasis: 'ITEMS_SUBTOTAL',
      roundingMode: 'HALF_UP',
      version: 2,
      createdAt: now,
      updatedAt: now,
      chargeRules: [
        {
          id: 'rule-1',
          policyId: 'policy-1',
          code: 'PACKAGING',
          type: 'PACKAGING',
          label: 'Packaging',
          amountInToman: 15_000n,
          applicability: 'ALWAYS',
          taxable: false,
          isEnabled: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
    });

    const policy = await repository.findByBranchId('branch-1');

    expect(policy).not.toBeNull();
    expect(policy?.taxRate.basisPoints).toBe(900);
    expect(policy?.version).toBe(2);
    expect(policy?.chargeRules[0].amount.amountInToman).toBe(15_000);
  });

  it('throws BranchPricingPolicyConcurrencyConflictError on P2002 save collision', async () => {
    const policy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      now,
    });
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique failed', {
      code: 'P2002',
      clientVersion: 'test',
    });
    prisma.branchPricingPolicy.create.mockRejectedValue(p2002);

    await expect(repository.save(policy)).rejects.toThrow(
      BranchPricingPolicyConcurrencyConflictError,
    );
  });

  it('throws BranchPricingPolicyConcurrencyConflictError when optimistic version check matches zero rows', async () => {
    const policy = BranchPricingPolicy.create({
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
          amountInToman: 10_000,
          applicability: CHARGE_APPLICABILITY.ALWAYS,
          taxable: false,
          isEnabled: true,
        },
      ],
      now,
    });
    prisma.branchPricingPolicy.updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.update(policy)).rejects.toThrow(
      BranchPricingPolicyConcurrencyConflictError,
    );
  });

  it('propagates P2034 serialization errors without normalizing', async () => {
    const policy = BranchPricingPolicy.create({
      organizationId: 'org-1',
      branchId: 'branch-1',
      taxRateBps: 0,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      now,
    });
    const p2034 = new Prisma.PrismaClientKnownRequestError('Serialization', {
      code: 'P2034',
      clientVersion: 'test',
    });
    prisma.branchPricingPolicy.create.mockRejectedValue(p2034);

    await expect(repository.save(policy)).rejects.toBe(p2034);
  });
});
