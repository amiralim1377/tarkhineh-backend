import { Logger } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { ModuleRef } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UpsertRecurringJobInput } from '../../application/ports/recurring-job-scheduler.port.js';
import { BullMqRecurringJobSchedulerAdapter } from './bullmq-recurring-job-scheduler.adapter.js';
import { RecurringJobQueueNotRegisteredError } from './errors/recurring-job-queue-not-registered.error.js';

const QUEUE_NAME = 'cart-expiration';
const SCHEDULER_ID = 'cart-inactivity-expiration';
const JOB_NAME = 'expire-inactive-carts';

const DEFAULT_INTERVAL_MS = 60_000;

function createInput(
  overrides: Partial<UpsertRecurringJobInput> = {},
): UpsertRecurringJobInput {
  return {
    queueName: QUEUE_NAME,
    schedulerId: SCHEDULER_ID,
    jobName: JOB_NAME,
    data: {},
    schedule: {
      type: 'INTERVAL',
      intervalMs: DEFAULT_INTERVAL_MS,
    },
    ...overrides,
  };
}

function createSut() {
  const upsertJobScheduler = vi.fn().mockResolvedValue(undefined);

  // BullMQ's removeJobScheduler contract returns a boolean.
  const removeJobScheduler = vi.fn().mockResolvedValue(true);

  const queue = {
    upsertJobScheduler,
    removeJobScheduler,
  } as unknown as Queue;

  const getQueue = vi.fn().mockReturnValue(queue);

  const moduleRef = {
    get: getQueue,
  } as unknown as ModuleRef;

  const adapter = new BullMqRecurringJobSchedulerAdapter(moduleRef);

  return {
    adapter,
    queue,
    getQueue,
    upsertJobScheduler,
    removeJobScheduler,
  };
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error: unknown) {
    return error;
  }

  throw new Error('Expected promise to reject, but it resolved.');
}

describe('BullMqRecurringJobSchedulerAdapter', () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('upsertRecurringJob', () => {
    it('registers an interval-based recurring job', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(createInput());

      expect(sut.getQueue).toHaveBeenCalledExactlyOnceWith(
        getQueueToken(QUEUE_NAME),
        { strict: false },
      );

      expect(sut.upsertJobScheduler).toHaveBeenCalledExactlyOnceWith(
        SCHEDULER_ID,
        {
          every: DEFAULT_INTERVAL_MS,
        },
        {
          name: JOB_NAME,
          data: {},
          opts: {
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 5_000,
            },
            removeOnComplete: 100,
            removeOnFail: 1_000,
          },
        },
      );
    });

    it('registers a cron-based recurring job with timezone', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(
        createInput({
          schedule: {
            type: 'CRON',
            expression: '0 0 2 * * *',
            timezone: 'Asia/Tehran',
          },
        }),
      );

      expect(sut.upsertJobScheduler).toHaveBeenCalledExactlyOnceWith(
        SCHEDULER_ID,
        {
          pattern: '0 0 2 * * *',
          tz: 'Asia/Tehran',
        },
        expect.objectContaining({
          name: JOB_NAME,
          data: {},
        }),
      );
    });

    it('registers a cron-based recurring job without timezone', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(
        createInput({
          schedule: {
            type: 'CRON',
            expression: '0 0 * * *',
          },
        }),
      );

      expect(sut.upsertJobScheduler).toHaveBeenCalledExactlyOnceWith(
        SCHEDULER_ID,
        {
          pattern: '0 0 * * *',
        },
        expect.any(Object),
      );
    });

    it('trims cron expression and timezone', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(
        createInput({
          schedule: {
            type: 'CRON',
            expression: '  0 0 2 * * *  ',
            timezone: '  Asia/Tehran  ',
          },
        }),
      );

      expect(sut.upsertJobScheduler).toHaveBeenCalledWith(
        SCHEDULER_ID,
        {
          pattern: '0 0 2 * * *',
          tz: 'Asia/Tehran',
        },
        expect.any(Object),
      );
    });

    it('applies custom retry and retention policies', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(
        createInput({
          retry: {
            maxAttempts: 5,
            backoff: {
              strategy: 'fixed',
              delayMs: 2_000,
            },
          },
          retention: {
            removeOnComplete: 20,
            removeOnFail: 50,
          },
        }),
      );

      expect(sut.upsertJobScheduler).toHaveBeenCalledWith(
        SCHEDULER_ID,
        {
          every: DEFAULT_INTERVAL_MS,
        },
        {
          name: JOB_NAME,
          data: {},
          opts: {
            attempts: 5,
            backoff: {
              type: 'fixed',
              delay: 2_000,
            },
            removeOnComplete: 20,
            removeOnFail: 50,
          },
        },
      );
    });

    it('uses default retry and retention policies when not provided', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(createInput());

      expect(sut.upsertJobScheduler).toHaveBeenCalledWith(
        SCHEDULER_ID,
        {
          every: DEFAULT_INTERVAL_MS,
        },
        expect.objectContaining({
          opts: {
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 5_000,
            },
            removeOnComplete: 100,
            removeOnFail: 1_000,
          },
        }),
      );
    });

    it('allows zero retention counts', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(
        createInput({
          retention: {
            removeOnComplete: 0,
            removeOnFail: 0,
          },
        }),
      );

      expect(sut.upsertJobScheduler).toHaveBeenCalledWith(
        SCHEDULER_ID,
        {
          every: DEFAULT_INTERVAL_MS,
        },
        expect.objectContaining({
          opts: expect.objectContaining({
            removeOnComplete: 0,
            removeOnFail: 0,
          }),
        }),
      );
    });

    it('passes job data to the recurring job template', async () => {
      const sut = createSut();

      const data = {
        context: 'cart',
        batchSize: 100,
      };

      await sut.adapter.upsertRecurringJob(createInput({ data }));

      expect(sut.upsertJobScheduler).toHaveBeenCalledWith(
        SCHEDULER_ID,
        {
          every: DEFAULT_INTERVAL_MS,
        },
        expect.objectContaining({
          name: JOB_NAME,
          data,
        }),
      );
    });

    it('rejects an empty queue name', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(createInput({ queueName: '   ' })),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects an empty scheduler ID', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(createInput({ schedulerId: '   ' })),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects an empty job name', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(createInput({ jobName: '   ' })),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects invalid interval values', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            schedule: {
              type: 'INTERVAL',
              intervalMs: 0,
            },
          }),
        ),
      ).rejects.toThrow(RangeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects decimal interval values', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            schedule: {
              type: 'INTERVAL',
              intervalMs: 1_000.5,
            },
          }),
        ),
      ).rejects.toThrow(RangeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects empty cron expressions', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            schedule: {
              type: 'CRON',
              expression: '   ',
            },
          }),
        ),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects empty cron timezone values', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            schedule: {
              type: 'CRON',
              expression: '0 0 * * *',
              timezone: '   ',
            },
          }),
        ),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects invalid retry attempt counts', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            retry: {
              maxAttempts: 0,
            },
          }),
        ),
      ).rejects.toThrow(RangeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects negative retry backoff delays', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            retry: {
              maxAttempts: 3,
              backoff: {
                strategy: 'fixed',
                delayMs: -1,
              },
            },
          }),
        ),
      ).rejects.toThrow(RangeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects negative retention counts', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            retention: {
              removeOnComplete: -1,
            },
          }),
        ),
      ).rejects.toThrow(RangeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects decimal retention counts', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.upsertRecurringJob(
          createInput({
            retention: {
              removeOnFail: 1.5,
            },
          }),
        ),
      ).rejects.toThrow(RangeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('throws a descriptive error when the queue is not registered', async () => {
      const sut = createSut();

      const originalError = new Error('Unknown element');

      sut.getQueue.mockImplementation(() => {
        throw originalError;
      });

      const error = await captureError(
        sut.adapter.upsertRecurringJob(createInput()),
      );

      expect(error).toBeInstanceOf(RecurringJobQueueNotRegisteredError);

      expect(error).toMatchObject({
        cause: originalError,
        metadata: {
          queueName: QUEUE_NAME,
        },
      });

      expect(sut.getQueue).toHaveBeenCalledExactlyOnceWith(
        getQueueToken(QUEUE_NAME),
        { strict: false },
      );

      expect(sut.upsertJobScheduler).not.toHaveBeenCalled();
    });

    it('propagates BullMQ errors without converting them', async () => {
      const sut = createSut();

      const redisError = new Error('Redis connection failed');

      sut.upsertJobScheduler.mockRejectedValueOnce(redisError);

      await expect(sut.adapter.upsertRecurringJob(createInput())).rejects.toBe(
        redisError,
      );
    });

    it('reuses a cached queue when resolving the same queue multiple times', async () => {
      const sut = createSut();

      await sut.adapter.upsertRecurringJob(createInput());

      await sut.adapter.removeRecurringJob({
        queueName: QUEUE_NAME,
        schedulerId: SCHEDULER_ID,
      });

      expect(sut.getQueue).toHaveBeenCalledTimes(1);
    });
  });

  describe('removeRecurringJob', () => {
    it('removes an existing recurring job', async () => {
      const sut = createSut();

      sut.removeJobScheduler.mockResolvedValueOnce(true);

      const result = await sut.adapter.removeRecurringJob({
        queueName: QUEUE_NAME,
        schedulerId: SCHEDULER_ID,
      });

      expect(result).toBe(true);

      expect(sut.removeJobScheduler).toHaveBeenCalledExactlyOnceWith(
        SCHEDULER_ID,
      );
    });

    it('returns false when the scheduler does not exist', async () => {
      const sut = createSut();

      sut.removeJobScheduler.mockResolvedValueOnce(false);

      const result = await sut.adapter.removeRecurringJob({
        queueName: QUEUE_NAME,
        schedulerId: SCHEDULER_ID,
      });

      expect(result).toBe(false);

      expect(sut.removeJobScheduler).toHaveBeenCalledExactlyOnceWith(
        SCHEDULER_ID,
      );
    });

    it('rejects an empty queue name', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.removeRecurringJob({
          queueName: '   ',
          schedulerId: SCHEDULER_ID,
        }),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('rejects an empty scheduler ID', async () => {
      const sut = createSut();

      await expect(
        sut.adapter.removeRecurringJob({
          queueName: QUEUE_NAME,
          schedulerId: '   ',
        }),
      ).rejects.toThrow(TypeError);

      expect(sut.getQueue).not.toHaveBeenCalled();
    });

    it('throws a descriptive error when the queue is not registered', async () => {
      const sut = createSut();

      const originalError = new Error('Unknown element');

      sut.getQueue.mockImplementation(() => {
        throw originalError;
      });

      const error = await captureError(
        sut.adapter.removeRecurringJob({
          queueName: QUEUE_NAME,
          schedulerId: SCHEDULER_ID,
        }),
      );

      expect(error).toBeInstanceOf(RecurringJobQueueNotRegisteredError);

      expect(error).toMatchObject({
        cause: originalError,
        metadata: {
          queueName: QUEUE_NAME,
        },
      });

      expect(sut.removeJobScheduler).not.toHaveBeenCalled();
    });

    it('propagates BullMQ removal errors without converting them', async () => {
      const sut = createSut();

      const redisError = new Error('Redis connection failed');

      sut.removeJobScheduler.mockRejectedValueOnce(redisError);

      await expect(
        sut.adapter.removeRecurringJob({
          queueName: QUEUE_NAME,
          schedulerId: SCHEDULER_ID,
        }),
      ).rejects.toBe(redisError);
    });
  });
});
