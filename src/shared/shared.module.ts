import { Module } from '@nestjs/common';
import { CLOCK } from './application/ports/clock.port.js';
import { SystemClock } from './infrastructure/time/system-clock.js';
import { SECURE_TOKEN_FACTORY } from './application/ports/secure-token-factory.port.js';
import { CryptoSecureTokenFactory } from './infrastructure/security/crypto-secure-token.factory.js';
import { PinoLoggerAdapter } from './infrastructure/logging/pino-logger.adapter.js';
import { LOGGER_PORT } from './application/ports/logger.port.js';
import { PaginationModule } from './infrastructure/pagination/pagination.module.js';

@Module({
  imports: [PaginationModule],
  providers: [
    PinoLoggerAdapter,
    {
      provide: CLOCK,
      useClass: SystemClock,
    },
    {
      provide: SECURE_TOKEN_FACTORY,
      useClass: CryptoSecureTokenFactory,
    },
    {
      provide: LOGGER_PORT,
      useExisting: PinoLoggerAdapter,
    },
  ],
  exports: [CLOCK, SECURE_TOKEN_FACTORY, LOGGER_PORT, PaginationModule],
})
export class SharedModule {}
