import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  CreatePricingCompensationInput,
  PricingCompensationRecordStatus,
  PricingUsageCompensationRecord,
  PricingUsageCompensationRepository,
} from '../../application/ports/pricing-usage-compensation.repository.port.js';

@Injectable()
export class PrismaPricingUsageCompensationRepository
  implements PricingUsageCompensationRepository
{
  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async recordFailure(
    input: CreatePricingCompensationInput,
  ): Promise<PricingUsageCompensationRecord> {
    const id = randomUUID();
    try {
      const record = await this.prisma.pricingUsageCompensation.upsert({
        where: { reservationKey: input.reservationKey.trim() },
        create: {
          id,
          organizationId: input.organizationId.trim(),
          quoteId: input.quoteId.trim(),
          reservationKey: input.reservationKey.trim(),
          reason: input.reason.trim(),
          originalErrorCode: input.originalErrorCode,
          lastErrorMessage: input.lastErrorMessage?.slice(0, 500) ?? null,
          status: 'PENDING',
          attempts: 1,
          nextRetryAt: input.nextRetryAt,
          resolvedAt: null,
          createdAt: input.now,
          updatedAt: input.now,
        },
        update: {
          lastErrorMessage: input.lastErrorMessage?.slice(0, 500) ?? null,
          status: 'PENDING',
          attempts: { increment: 1 },
          nextRetryAt: input.nextRetryAt,
          updatedAt: input.now,
        },
      });

      return this.toRecord(record);
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async findDuePending(
    now: Date,
    limit: number,
  ): Promise<readonly PricingUsageCompensationRecord[]> {
    try {
      const records = await this.prisma.pricingUsageCompensation.findMany({
        where: {
          status: 'PENDING',
          nextRetryAt: { lte: now },
        },
        orderBy: [{ nextRetryAt: 'asc' }, { id: 'asc' }],
        take: limit,
      });

      return records.map((r) => this.toRecord(r));
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markResolved(id: string, now: Date): Promise<void> {
    try {
      await this.prisma.pricingUsageCompensation.updateMany({
        where: { id, status: { in: ['PENDING', 'FAILED'] } },
        data: {
          status: 'RESOLVED',
          resolvedAt: now,
          updatedAt: now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  async markAttemptFailed(params: {
    readonly id: string;
    readonly errorMessage: string;
    readonly nextRetryAt: Date;
    readonly exhaustAfterAttempts: number;
    readonly now: Date;
  }): Promise<void> {
    try {
      const current = await this.prisma.pricingUsageCompensation.findUnique({
        where: { id: params.id },
        select: { attempts: true, status: true },
      });
      if (!current || current.status === 'RESOLVED') {
        return;
      }

      const nextAttempts = current.attempts + 1;
      const status: PricingCompensationRecordStatus =
        nextAttempts >= params.exhaustAfterAttempts ? 'FAILED' : 'PENDING';

      await this.prisma.pricingUsageCompensation.update({
        where: { id: params.id },
        data: {
          attempts: nextAttempts,
          status,
          lastErrorMessage: params.errorMessage.slice(0, 500),
          nextRetryAt: params.nextRetryAt,
          updatedAt: params.now,
        },
      });
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }

  private toRecord(row: {
    id: string;
    organizationId: string;
    quoteId: string;
    reservationKey: string;
    reason: string;
    originalErrorCode: string | null;
    lastErrorMessage: string | null;
    status: string;
    attempts: number;
    nextRetryAt: Date;
    resolvedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): PricingUsageCompensationRecord {
    return {
      ...row,
      status: row.status as PricingCompensationRecordStatus,
    };
  }
}
