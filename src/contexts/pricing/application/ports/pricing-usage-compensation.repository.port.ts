export const PRICING_USAGE_COMPENSATION_REPOSITORY_PORT = Symbol(
  'PRICING_USAGE_COMPENSATION_REPOSITORY_PORT',
);

export type PricingCompensationRecordStatus = 'PENDING' | 'RESOLVED' | 'FAILED';

export interface PricingUsageCompensationRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly quoteId: string;
  readonly reservationKey: string;
  readonly reason: string;
  readonly originalErrorCode: string | null;
  readonly lastErrorMessage: string | null;
  readonly status: PricingCompensationRecordStatus;
  readonly attempts: number;
  readonly nextRetryAt: Date;
  readonly resolvedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreatePricingCompensationInput {
  readonly organizationId: string;
  readonly quoteId: string;
  readonly reservationKey: string;
  readonly reason: string;
  readonly originalErrorCode: string | null;
  readonly lastErrorMessage: string | null;
  readonly nextRetryAt: Date;
  readonly now: Date;
}

export interface PricingUsageCompensationRepository {
  recordFailure(
    input: CreatePricingCompensationInput,
  ): Promise<PricingUsageCompensationRecord>;

  findDuePending(
    now: Date,
    limit: number,
  ): Promise<readonly PricingUsageCompensationRecord[]>;

  markResolved(id: string, now: Date): Promise<void>;

  markAttemptFailed(params: {
    readonly id: string;
    readonly errorMessage: string;
    readonly nextRetryAt: Date;
    readonly exhaustAfterAttempts: number;
    readonly now: Date;
  }): Promise<void>;
}
