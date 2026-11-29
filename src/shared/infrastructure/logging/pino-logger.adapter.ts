import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type {
  LoggerPort,
  LogContext,
} from '../../application/ports/logger.port.js';

@Injectable()
export class PinoLoggerAdapter implements LoggerPort {
  constructor(private readonly pinoLogger: PinoLogger) {}

  debug(message: string, context: LogContext = {}): void {
    this.pinoLogger.debug(context, message);
  }

  info(message: string, context: LogContext = {}): void {
    this.pinoLogger.info(context, message);
  }

  warn(message: string, context: LogContext = {}): void {
    this.pinoLogger.warn(context, message);
  }

  error(message: string, context: LogContext = {}): void {
    this.pinoLogger.error(context, message);
  }
}
