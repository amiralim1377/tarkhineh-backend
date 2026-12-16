import { getQueueToken } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { JobsOptions, Queue } from 'bullmq';

import type {
  JsonObject,
  RecurringJobSchedulerPort,
  RemoveRecurringJobInput,
  UpsertRecurringJobInput,
} from '../../application/ports/recurring-job-scheduler.port.js';

import { RecurringJobQueueNotRegisteredError } from './errors/recurring-job-queue-not-registered.error.js';

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BACKOFF_DELAY_MS = 5_000;

const DEFAULT_REMOVE_ON_COMPLETE = 100;
const DEFAULT_REMOVE_ON_FAIL = 1_000;

@Injectable()
export class BullMqRecurringJobSchedulerAdapter implements RecurringJobSchedulerPort {
  private readonly logger = new Logger(BullMqRecurringJobSchedulerAdapter.name);

  private readonly queueCache = new Map<string, Queue>();

  constructor(private readonly moduleRef: ModuleRef) {}

  /**
   * Creates or updates a recurring BullMQ Job Scheduler.
   */
  async upsertRecurringJob<TData extends JsonObject>(
    input: UpsertRecurringJobInput<TData>,
  ): Promise<void> {
    this.validateUpsertInput(input);

    const queueName = input.queueName.trim();
    const schedulerId = input.schedulerId.trim();
    const jobName = input.jobName.trim();

    const queue = this.resolveQueue(queueName);

    const repeatOptions =
      input.schedule.type === 'INTERVAL'
        ? {
            every: input.schedule.intervalMs,
          }
        : {
            pattern: input.schedule.expression.trim(),
            ...(input.schedule.timezone !== undefined
              ? { tz: input.schedule.timezone.trim() }
              : {}),
          };

    const jobOptions: JobsOptions = {
      attempts: input.retry?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,

      backoff: {
        type: input.retry?.backoff?.strategy ?? 'exponential',
        delay: input.retry?.backoff?.delayMs ?? DEFAULT_BACKOFF_DELAY_MS,
      },

      removeOnComplete:
        input.retention?.removeOnComplete ?? DEFAULT_REMOVE_ON_COMPLETE,

      removeOnFail: input.retention?.removeOnFail ?? DEFAULT_REMOVE_ON_FAIL,
    };

    try {
      await queue.upsertJobScheduler(schedulerId, repeatOptions, {
        name: jobName,
        data: input.data,
        opts: jobOptions,
      });

      this.logger.debug(
        `Recurring Job Scheduler "${schedulerId}" registered in queue "${queueName}".`,
      );
    } catch (error: unknown) {
      this.logger.error(
        `Failed to register recurring Job Scheduler "${schedulerId}" in queue "${queueName}".`,
        this.getSafeErrorStack(error),
      );

      throw error;
    }
  }

  /**
   * Removes an existing recurring BullMQ Job Scheduler.
   *
   * Returns true when a scheduler was removed.
   * Returns false when the scheduler does not exist.
   */
  async removeRecurringJob(input: RemoveRecurringJobInput): Promise<boolean> {
    this.validateIdentifier(input.queueName, 'Queue name');
    this.validateIdentifier(input.schedulerId, 'Scheduler ID');

    const queueName = input.queueName.trim();
    const schedulerId = input.schedulerId.trim();

    const queue = this.resolveQueue(queueName);

    try {
      const removed = await queue.removeJobScheduler(schedulerId);

      this.logger.debug(
        removed
          ? `Recurring Job Scheduler "${schedulerId}" removed from queue "${queueName}".`
          : `Recurring Job Scheduler "${schedulerId}" was not found in queue "${queueName}".`,
      );

      return removed;
    } catch (error: unknown) {
      this.logger.error(
        `Failed to remove recurring Job Scheduler "${schedulerId}" from queue "${queueName}".`,
        this.getSafeErrorStack(error),
      );

      throw error;
    }
  }

  /**
   * Resolves and caches a registered BullMQ queue.
   */
  private resolveQueue(queueName: string): Queue {
    const cachedQueue = this.queueCache.get(queueName);

    if (cachedQueue) {
      return cachedQueue;
    }

    try {
      const queue = this.moduleRef.get<Queue>(getQueueToken(queueName), {
        strict: false,
      });

      if (!queue) {
        throw new Error('Queue provider resolved to an empty value.');
      }

      this.queueCache.set(queueName, queue);

      this.logger.debug(`BullMQ queue "${queueName}" resolved successfully.`);

      return queue;
    } catch (error: unknown) {
      this.logger.error(
        `Unable to resolve BullMQ queue "${queueName}" (errorType: ${this.getSafeErrorType(error)}).`,
      );

      throw new RecurringJobQueueNotRegisteredError(queueName, error);
    }
  }

  /**
   * Validates all recurring job input before accessing BullMQ.
   */
  private validateUpsertInput<TData extends JsonObject>(
    input: UpsertRecurringJobInput<TData>,
  ): void {
    this.validateIdentifier(input.queueName, 'Queue name');
    this.validateIdentifier(input.schedulerId, 'Scheduler ID');
    this.validateIdentifier(input.jobName, 'Job name');

    this.validateSchedule(input.schedule);

    if (input.retry) {
      this.validateRetryPolicy(input.retry);
    }

    if (input.retention) {
      this.validateRetention(
        input.retention.removeOnComplete,
        'removeOnComplete',
      );

      this.validateRetention(input.retention.removeOnFail, 'removeOnFail');
    }
  }

  /**
   * Validates the selected scheduling strategy.
   */
  private validateSchedule(
    schedule: UpsertRecurringJobInput['schedule'],
  ): void {
    if (!schedule || typeof schedule !== 'object') {
      throw new TypeError('Recurring job schedule is required.');
    }

    switch (schedule.type) {
      case 'INTERVAL': {
        if (
          !Number.isSafeInteger(schedule.intervalMs) ||
          schedule.intervalMs <= 0
        ) {
          throw new RangeError(
            'Recurring job interval must be a positive safe integer.',
          );
        }

        return;
      }

      case 'CRON': {
        if (
          typeof schedule.expression !== 'string' ||
          !schedule.expression.trim()
        ) {
          throw new TypeError('Cron expression must be a non-empty string.');
        }

        if (
          schedule.timezone !== undefined &&
          (typeof schedule.timezone !== 'string' || !schedule.timezone.trim())
        ) {
          throw new TypeError(
            'Cron timezone must be a non-empty string when provided.',
          );
        }

        return;
      }

      default:
        throw new TypeError('Unsupported recurring job schedule type.');
    }
  }

  /**
   * Validates retry configuration.
   */
  private validateRetryPolicy(
    retry: NonNullable<UpsertRecurringJobInput['retry']>,
  ): void {
    if (!Number.isSafeInteger(retry.maxAttempts) || retry.maxAttempts < 1) {
      throw new RangeError(
        'Retry maxAttempts must be a positive safe integer.',
      );
    }

    if (
      retry.backoff &&
      (!Number.isSafeInteger(retry.backoff.delayMs) ||
        retry.backoff.delayMs < 0)
    ) {
      throw new RangeError(
        'Retry backoff delay must be a non-negative safe integer.',
      );
    }
  }

  /**
   * Validates job retention counts.
   */
  private validateRetention(
    value: number | undefined,
    fieldName: string,
  ): void {
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
      throw new RangeError(`${fieldName} must be a non-negative safe integer.`);
    }
  }

  /**
   * Validates queue and scheduler identifiers.
   */
  private validateIdentifier(value: string, fieldName: string): void {
    if (typeof value !== 'string' || !value.trim()) {
      throw new TypeError(`${fieldName} must not be empty.`);
    }
  }

  /**
   * Returns a safe error type for infrastructure logging.
   */
  private getSafeErrorType(error: unknown): string {
    return error instanceof Error &&
      /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(error.name)
      ? error.name
      : 'UnknownError';
  }

  /**
   * Returns the error stack for infrastructure diagnostics.
   */
  private getSafeErrorStack(error: unknown): string | undefined {
    return error instanceof Error ? error.stack : undefined;
  }
}
