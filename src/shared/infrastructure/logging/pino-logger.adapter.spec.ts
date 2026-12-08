import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PinoLogger } from 'nestjs-pino';
import { PinoLoggerAdapter } from './pino-logger.adapter.js';

describe('PinoLoggerAdapter', () => {
  let adapter: PinoLoggerAdapter;

  const pinoLogger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  } as unknown as PinoLogger;

  beforeEach(() => {
    vi.clearAllMocks();
    adapter = new PinoLoggerAdapter(pinoLogger);
  });

  it('should forward debug logs to Pino', () => {
    const context = {
      event: 'menu.category.debug',
      menuCategoryId: 'category-1',
    };

    adapter.debug('Debug message', context);

    expect(pinoLogger.debug).toHaveBeenCalledWith(context, 'Debug message');
  });

  it('should forward info logs to Pino', () => {
    const context = {
      event: 'menu.category.created',
      menuCategoryId: 'category-1',
    };

    adapter.info('Menu category created', context);

    expect(pinoLogger.info).toHaveBeenCalledWith(
      context,
      'Menu category created',
    );
  });

  it('should forward warn logs to Pino', () => {
    const context = {
      event: 'menu.category.warning',
    };

    adapter.warn('Warning message', context);

    expect(pinoLogger.warn).toHaveBeenCalledWith(context, 'Warning message');
  });

  it('should forward error logs to Pino', () => {
    const context = {
      event: 'menu.category.creation.failed',
      organizationId: 'organization-1',
    };

    adapter.error('Menu category creation failed', context);

    expect(pinoLogger.error).toHaveBeenCalledWith(
      context,
      'Menu category creation failed',
    );
  });

  it('should use an empty context when no context is provided', () => {
    adapter.info('Application started');

    expect(pinoLogger.info).toHaveBeenCalledWith({}, 'Application started');
  });
});
