import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  PaymentConfigPort,
  PaymentRuntimeConfig,
} from '../../application/ports/payment-supporting.ports.js';
import { MERCHANT_ACCOUNT_ENVIRONMENT } from '../../domain/types/payment.types.js';

@Injectable()
export class PaymentConfigAdapter implements PaymentConfigPort {
  constructor(private readonly configService: ConfigService) {}

  getConfig(): PaymentRuntimeConfig {
    const nodeEnv = this.configService.get<string>('NODE_ENV') ?? 'development';
    return {
      defaultTimeoutSeconds:
        this.configService.get<number>('PAYMENT_DEFAULT_TIMEOUT_SECONDS') ??
        900,
      staleAttemptGraceSeconds:
        this.configService.get<number>('PAYMENT_STALE_ATTEMPT_GRACE_SECONDS') ??
        120,
      initiationLeaseSeconds:
        this.configService.get<number>('PAYMENT_INITIATION_LEASE_SECONDS') ??
        120,
      initiationReplayWindowSeconds:
        this.configService.get<number>(
          'PAYMENT_INITIATION_REPLAY_WINDOW_SECONDS',
        ) ?? 7_776_000,
      callbackBaseUrl:
        this.configService.get<string>('PAYMENT_CALLBACK_BASE_URL') ??
        this.configService.get<string>('API_PUBLIC_URL') ??
        null,
      activeEnvironment:
        nodeEnv === 'production'
          ? MERCHANT_ACCOUNT_ENVIRONMENT.PRODUCTION
          : MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX,
      reconciliationIntervalMs:
        this.configService.get<number>('PAYMENT_RECONCILIATION_INTERVAL_MS') ??
        30_000,
      expirationIntervalMs:
        this.configService.get<number>('PAYMENT_EXPIRATION_INTERVAL_MS') ??
        60_000,
      outboxDispatchIntervalMs:
        this.configService.get<number>('PAYMENT_OUTBOX_DISPATCH_INTERVAL_MS') ??
        15_000,
      healthDegradedThreshold:
        this.configService.get<number>('PAYMENT_HEALTH_DEGRADED_THRESHOLD') ??
        2,
      healthUnhealthyThreshold:
        this.configService.get<number>('PAYMENT_HEALTH_UNHEALTHY_THRESHOLD') ??
        5,
      healthCircuitOpenDurationSeconds:
        this.configService.get<number>('PAYMENT_HEALTH_CIRCUIT_OPEN_SECONDS') ??
        60,
    };
  }

  buildCallbackUrl(provider: string, attemptId: string): string {
    const base = (
      this.getConfig().callbackBaseUrl ?? 'http://localhost:3000'
    ).replace(/\/+$/, '');
    return `${base}/payments/callbacks/${encodeURIComponent(provider.toLowerCase())}?attemptId=${encodeURIComponent(attemptId)}`;
  }
}
