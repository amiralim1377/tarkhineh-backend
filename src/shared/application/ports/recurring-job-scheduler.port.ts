export const RECURRING_JOB_SCHEDULER_PORT = Symbol(
  'RECURRING_JOB_SCHEDULER_PORT',
);

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type JsonObject = {
  readonly [key: string]: JsonValue;
};

/**
 * Defines the scheduling strategy independently of BullMQ.
 */
export type RecurringJobSchedule =
  | {
      readonly type: 'INTERVAL';
      readonly intervalMs: number;
      readonly expression?: never;
      readonly timezone?: never;
    }
  | {
      readonly type: 'CRON';
      readonly expression: string;
      readonly timezone?: string;
      readonly intervalMs?: never;
    };

export type RecurringJobBackoffStrategy = 'fixed' | 'exponential';

/**
 * Defines how failed jobs should be retried.
 */
export interface RecurringJobRetryPolicy {
  /**
   * Total number of attempts, including the initial execution.
   */
  readonly maxAttempts: number;

  readonly backoff?: {
    readonly strategy: RecurringJobBackoffStrategy;
    readonly delayMs: number;
  };
}

/**
 * Defines how many completed and failed jobs should be retained.
 */
export interface RecurringJobRetentionPolicy {
  readonly removeOnComplete?: number;
  readonly removeOnFail?: number;
}

/**
 * Input required to create or update a recurring job.
 */
export interface UpsertRecurringJobInput<
  TData extends JsonObject = JsonObject,
> {
  readonly queueName: string;
  readonly schedulerId: string;
  readonly jobName: string;
  readonly data: TData;
  readonly schedule: RecurringJobSchedule;
  readonly retry?: RecurringJobRetryPolicy;
  readonly retention?: RecurringJobRetentionPolicy;
}

/**
 * Input required to remove a recurring job.
 */
export interface RemoveRecurringJobInput {
  readonly queueName: string;
  readonly schedulerId: string;
}

/**
 * Shared contract for managing recurring background jobs.
 */
export interface RecurringJobSchedulerPort {
  upsertRecurringJob<TData extends JsonObject>(
    input: UpsertRecurringJobInput<TData>,
  ): Promise<void>;

  removeRecurringJob(input: RemoveRecurringJobInput): Promise<boolean>;
}
