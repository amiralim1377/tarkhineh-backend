import { ApplicationError } from '../../../application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../errors/error-category.js';

export class RecurringJobQueueNotRegisteredError extends ApplicationError {
  override readonly code = 'SHARED.RECURRING_JOB_QUEUE_NOT_REGISTERED';

  override readonly category = ERROR_CATEGORY.DEPENDENCY_UNAVAILABLE;

  constructor(queueName: string, originalError?: unknown) {
    super(
      `BullMQ queue "${queueName}" is not registered. ` +
        `Register it using BullModule.registerQueue({ name: '${queueName}' }) ` +
        'and ensure the queue is available in the application context.',
      {
        cause: originalError,
        metadata: {
          queueName,
        },
      },
    );
  }
}
