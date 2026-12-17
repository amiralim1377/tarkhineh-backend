import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { LoggerPort } from '../../../../shared/application/ports/logger.port.js';
import type { PricingPromotionEvaluationPort } from '../ports/pricing-promotion-evaluation.port.js';
import type {
  PricingUsageCompensationRecord,
  PricingUsageCompensationRepository,
} from '../ports/pricing-usage-compensation.repository.port.js';
import { PricingCompensationRecoveryService } from './pricing-compensation-recovery.service.js';

describe('PricingCompensationRecoveryService', () => {
  const now = new Date('2026-12-17T12:00:00.000Z');
  const clock: Clock = { now: () => now };
  const logger: LoggerPort = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  function makeRecord(
    overrides: Partial<PricingUsageCompensationRecord> = {},
  ): PricingUsageCompensationRecord {
    return {
      id: 'comp-1',
      organizationId: 'org-1',
      quoteId: 'quote-1',
      reservationKey: 'price-quote:quote-1',
      reason: 'PRICE_QUOTE_SAVE_FAILED',
      originalErrorCode: null,
      lastErrorMessage: 'temporary outage',
      status: 'PENDING',
      attempts: 1,
      nextRetryAt: now,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  function createSut(records: readonly PricingUsageCompensationRecord[]) {
    const compensationRepository: PricingUsageCompensationRepository = {
      recordFailure: vi.fn(),
      findDuePending: vi.fn().mockResolvedValue(records),
      markResolved: vi.fn().mockResolvedValue(undefined),
      markAttemptFailed: vi.fn().mockResolvedValue(undefined),
    };
    const promotionPort: PricingPromotionEvaluationPort = {
      evaluatePromotions: vi.fn(),
      reserveUsages: vi.fn(),
      releaseUsages: vi.fn().mockResolvedValue(undefined),
      sanitizePublicCouponRejectionReason: vi.fn(),
    };

    const service = new PricingCompensationRecoveryService(
      compensationRepository,
      promotionPort,
      clock,
      logger,
    );

    return { service, compensationRepository, promotionPort };
  }

  it('resolves due compensation records when releaseUsages succeeds', async () => {
    const { service, compensationRepository, promotionPort } = createSut([
      makeRecord(),
    ]);

    const resolved = await service.processPendingCompensations();

    expect(resolved).toBe(1);
    expect(promotionPort.releaseUsages).toHaveBeenCalledWith({
      organizationId: 'org-1',
      reservationKey: 'price-quote:quote-1',
      reason: 'PRICE_QUOTE_SAVE_FAILED',
      now,
    });
    expect(compensationRepository.markResolved).toHaveBeenCalledWith(
      'comp-1',
      now,
    );
    expect(compensationRepository.markAttemptFailed).not.toHaveBeenCalled();
  });

  it('marks record resolved when Promotion reports reservation already absent', async () => {
    const { service, compensationRepository, promotionPort } = createSut([
      makeRecord({ id: 'comp-missing' }),
    ]);

    const notFoundErr = Object.assign(new Error('not found'), {
      code: 'PROMOTION.PROMOTION_RESERVATION_NOT_FOUND',
    });
    vi.mocked(promotionPort.releaseUsages).mockRejectedValueOnce(notFoundErr);

    const resolved = await service.processPendingCompensations();

    expect(resolved).toBe(1);
    expect(compensationRepository.markResolved).toHaveBeenCalledWith(
      'comp-missing',
      now,
    );
    expect(compensationRepository.markAttemptFailed).not.toHaveBeenCalled();
  });

  it('schedules exponential backoff retry via markAttemptFailed on transient failure', async () => {
    const { service, compensationRepository, promotionPort } = createSut([
      makeRecord({ id: 'comp-retry', attempts: 2 }),
    ]);

    vi.mocked(promotionPort.releaseUsages).mockRejectedValueOnce(
      new Error('Connection timeout'),
    );

    const resolved = await service.processPendingCompensations();

    expect(resolved).toBe(0);
    expect(compensationRepository.markResolved).not.toHaveBeenCalled();
    expect(compensationRepository.markAttemptFailed).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'comp-retry',
        errorMessage: 'Connection timeout',
        now,
      }),
    );
  });
});
