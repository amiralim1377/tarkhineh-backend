import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BranchPricingPolicyConcurrencyConflictError } from '../../../src/contexts/pricing/application/errors/branch-pricing-policy-concurrency-conflict.error.js';
import { DuplicatePriceQuoteIdempotencyError } from '../../../src/contexts/pricing/application/ports/price-quote.repository.port.js';
import { BranchPricingPolicy } from '../../../src/contexts/pricing/domain/entities/branch-pricing-policy.entity.js';
import { PricingCalculationDomainService } from '../../../src/contexts/pricing/domain/services/pricing-calculation.domain-service.js';
import { CHARGE_APPLICABILITY } from '../../../src/contexts/pricing/domain/types/charge-applicability.type.js';
import { CHARGE_TYPE } from '../../../src/contexts/pricing/domain/types/charge-type.type.js';
import { FULFILLMENT_TYPE } from '../../../src/contexts/pricing/domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../../src/contexts/pricing/domain/types/price-quote-status.type.js';
import { PRICE_SOURCE } from '../../../src/contexts/pricing/domain/types/price-source.type.js';
import { QUOTE_PURPOSE } from '../../../src/contexts/pricing/domain/types/quote-purpose.type.js';
import { ROUNDING_MODE } from '../../../src/contexts/pricing/domain/types/rounding-mode.type.js';
import { TAX_CALCULATION_BASIS } from '../../../src/contexts/pricing/domain/types/tax-calculation-basis.type.js';
import { PrismaBranchPricingPolicyRepository } from '../../../src/contexts/pricing/infrastructure/persistence/prisma-branch-pricing-policy.repository.js';
import { PrismaPriceQuoteRepository } from '../../../src/contexts/pricing/infrastructure/persistence/prisma-price-quote.repository.js';
import { PrismaPricingUsageCompensationRepository } from '../../../src/contexts/pricing/infrastructure/persistence/prisma-pricing-usage-compensation.repository.js';
import type { PrismaClient } from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { registerIntegrationTestInfrastructure } from '../infrastructure/testing/integration-test-infrastructure.js';

const infrastructure = registerIntegrationTestInfrastructure();

describe('Pricing Persistence (Integration)', () => {
  let prisma: PrismaClient;
  let policyRepository: PrismaBranchPricingPolicyRepository;
  let quoteRepository: PrismaPriceQuoteRepository;
  let compensationRepository: PrismaPricingUsageCompensationRepository;

  beforeEach(() => {
    prisma = infrastructure.database.client;
    const prismaService = prisma as unknown as PrismaService;
    policyRepository = new PrismaBranchPricingPolicyRepository(prismaService);
    quoteRepository = new PrismaPriceQuoteRepository(prismaService);
    compensationRepository = new PrismaPricingUsageCompensationRepository(
      prismaService,
    );
  });

  it('saves, reloads, updates with optimistic concurrency, and detects stale versions on BranchPricingPolicy', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const now = new Date('2026-12-10T10:00:00.000Z');

    const policy = BranchPricingPolicy.create({
      organizationId: orgId,
      branchId,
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
        {
          code: 'DELIVERY',
          type: CHARGE_TYPE.DELIVERY,
          label: 'Delivery',
          amountInToman: 35_000,
          applicability: CHARGE_APPLICABILITY.DELIVERY_ONLY,
          taxable: false,
          isEnabled: true,
        },
      ],
      now,
    });

    infrastructure.cleanup.add(async () => {
      await prisma.branchPricingPolicy.deleteMany({
        where: { id: policy.id },
      });
    });

    await policyRepository.save(policy);

    const loaded = await policyRepository.findByOrganizationAndBranchId(
      orgId,
      branchId,
    );
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(1);
    expect(loaded?.taxRate.basisPoints).toBe(900);
    expect(loaded?.chargeRules).toHaveLength(2);

    const staleCopy = await policyRepository.findByBranchId(branchId);
    expect(staleCopy).not.toBeNull();

    loaded!.updateSettings({
      taxRateBps: 1000,
      taxCalculationBasis: TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
      roundingMode: ROUNDING_MODE.HALF_EVEN,
      chargeRules: [
        {
          code: 'PACKAGING',
          type: CHARGE_TYPE.PACKAGING,
          label: 'Updated Packaging',
          amountInToman: 15_000,
          applicability: CHARGE_APPLICABILITY.ALWAYS,
          taxable: true,
          isEnabled: true,
        },
      ],
      now: new Date('2026-12-10T10:05:00.000Z'),
    });

    await policyRepository.update(loaded!);

    const updated = await policyRepository.findByBranchId(branchId);
    expect(updated?.version).toBe(2);
    expect(updated?.taxRate.basisPoints).toBe(1000);
    expect(updated?.roundingMode).toBe(ROUNDING_MODE.HALF_EVEN);
    expect(updated?.chargeRules).toHaveLength(1);
    expect(updated?.chargeRules[0].amount.amountInToman).toBe(15_000);

    staleCopy!.updateSettings({
      taxRateBps: 500,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.FLOOR,
      chargeRules: [],
      now: new Date('2026-12-10T10:06:00.000Z'),
    });

    await expect(policyRepository.update(staleCopy!)).rejects.toThrow(
      BranchPricingPolicyConcurrencyConflictError,
    );
  });

  it('saves and reconstitutes an immutable PriceQuote with lines, overrides, charges, and tax', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const now = new Date('2026-12-10T11:00:00.000Z');

    const policy = BranchPricingPolicy.create({
      organizationId: orgId,
      branchId,
      taxRateBps: 900,
      taxCalculationBasis: TAX_CALCULATION_BASIS.SUBTOTAL_AND_TAXABLE_CHARGES,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [
        {
          code: 'PACKAGING',
          type: CHARGE_TYPE.PACKAGING,
          label: 'Packaging',
          amountInToman: 10_000,
          applicability: CHARGE_APPLICABILITY.ALWAYS,
          taxable: true,
          isEnabled: true,
        },
      ],
      now,
    });

    const branchMenuItemId = randomUUID();
    const quote = new PricingCalculationDomainService().calculateQuote({
      organizationId: orgId,
      branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      requestedByUserId: randomUUID(),
      allowNonOrderableItems: false,
      branchPolicy: policy,
      now,
      status: PRICE_QUOTE_STATUS.ISSUED,
      lines: [
        {
          branchMenuItemId,
          quantity: 2,
          offering: {
            branchMenuItemId,
            menuItemId: randomUUID(),
            organizationId: orgId,
            branchId,
            basePriceInToman: 200_000,
            priceOverrideInToman: 180_000,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    infrastructure.cleanup.add(async () => {
      await prisma.priceQuote.deleteMany({ where: { id: quote.id } });
    });

    await quoteRepository.save(quote);

    const reloaded = await quoteRepository.findById(quote.id);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.id).toBe(quote.id);
    expect(reloaded?.isPolicyConfigured).toBe(true);
    expect(reloaded?.status).toBe(PRICE_QUOTE_STATUS.ISSUED);
    expect(reloaded?.lines).toHaveLength(1);
    expect(reloaded?.lines[0].resolvedPrice?.source).toBe(
      PRICE_SOURCE.BRANCH_OVERRIDE,
    );
    expect(reloaded?.lines[0].resolvedPrice?.effectivePrice.amountInToman).toBe(
      180_000,
    );
    expect(reloaded?.breakdown.itemsSubtotal.amountInToman).toBe(360_000);
    expect(reloaded?.breakdown.chargesTotal.amountInToman).toBe(10_000);
    expect(reloaded?.breakdown.taxSummary.taxAmount.amountInToman).toBe(33_300);
    expect(reloaded?.breakdown.finalTotal.amountInToman).toBe(403_300);

    // Unconfigured ISSUED records in database must fail domain invariant on reconstitution
    await prisma.priceQuote.update({
      where: { id: quote.id },
      data: { isPolicyConfigured: false },
    });
    await expect(quoteRepository.findById(quote.id)).rejects.toThrow();
  });

  it('enforces unique PriceQuote (requestedByUserId, idempotencyKey) and persists PricingUsageCompensation backoff lifecycle', async () => {
    const orgId = randomUUID();
    const branchId = randomUUID();
    const userId = randomUUID();
    const branchMenuItemId = randomUUID();
    const now = new Date('2026-12-17T12:00:00.000Z');
    const policy = BranchPricingPolicy.create({
      organizationId: orgId,
      branchId,
      taxRateBps: 0,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [],
      now,
    });
    const calc = new PricingCalculationDomainService();
    const q1 = calc.calculateQuote({
      organizationId: orgId,
      branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      requestedByUserId: userId,
      idempotencyKey: 'pg-idem-1',
      requestFingerprint: 'fp-1',
      allowNonOrderableItems: false,
      branchPolicy: policy,
      now,
      status: PRICE_QUOTE_STATUS.ISSUED,
      lines: [
        {
          branchMenuItemId,
          quantity: 1,
          offering: {
            branchMenuItemId,
            menuItemId: randomUUID(),
            organizationId: orgId,
            branchId,
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });
    const q2 = calc.calculateQuote({
      organizationId: orgId,
      branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: FULFILLMENT_TYPE.PICKUP,
      requestedByUserId: userId,
      idempotencyKey: 'pg-idem-1',
      requestFingerprint: 'fp-1',
      allowNonOrderableItems: false,
      branchPolicy: policy,
      now,
      status: PRICE_QUOTE_STATUS.ISSUED,
      lines: [
        {
          branchMenuItemId,
          quantity: 1,
          offering: {
            branchMenuItemId,
            menuItemId: randomUUID(),
            organizationId: orgId,
            branchId,
            basePriceInToman: 100_000,
            priceOverrideInToman: null,
            isOrderable: true,
            unavailableReason: null,
          },
        },
      ],
    });

    infrastructure.cleanup.add(async () => {
      await prisma.pricingUsageCompensation.deleteMany({
        where: { organizationId: orgId },
      });
      await prisma.priceQuote.deleteMany({
        where: { requestedByUserId: userId },
      });
    });

    await quoteRepository.save(q1);
    await expect(quoteRepository.save(q2)).rejects.toThrow(
      DuplicatePriceQuoteIdempotencyError,
    );

    const foundByKey = await quoteRepository.findByIdempotencyKey(
      userId,
      'pg-idem-1',
    );
    expect(foundByKey?.id).toBe(q1.id);

    const comp = await compensationRepository.recordFailure({
      organizationId: orgId,
      quoteId: q1.id,
      reservationKey: `price-quote:${q1.id}`,
      reason: 'PRICE_QUOTE_SAVE_FAILED',
      originalErrorCode: 'UNKNOWN',
      lastErrorMessage: 'Initial release failure',
      nextRetryAt: new Date(now.getTime() - 1000),
      now,
    });
    expect(comp.status).toBe('PENDING');
    expect(comp.attempts).toBe(1);

    const due = await compensationRepository.findDuePending(now, 10);
    expect(due.some((r) => r.id === comp.id)).toBe(true);

    await compensationRepository.markAttemptFailed({
      id: comp.id,
      errorMessage: 'Retry 1 failed',
      nextRetryAt: new Date(now.getTime() + 60_000),
      exhaustAfterAttempts: 3,
      now,
    });
    await compensationRepository.markAttemptFailed({
      id: comp.id,
      errorMessage: 'Retry 2 failed (final)',
      nextRetryAt: new Date(now.getTime() + 120_000),
      exhaustAfterAttempts: 3,
      now,
    });

    const exhaustedRow = await prisma.pricingUsageCompensation.findUniqueOrThrow({
      where: { id: comp.id },
    });
    expect(exhaustedRow.status).toBe('FAILED');
    expect(exhaustedRow.attempts).toBe(3);

    await compensationRepository.markResolved(comp.id, now);
    const resolvedRow = await prisma.pricingUsageCompensation.findUniqueOrThrow({
      where: { id: comp.id },
    });
    expect(resolvedRow.status).toBe('RESOLVED');
  });
});
