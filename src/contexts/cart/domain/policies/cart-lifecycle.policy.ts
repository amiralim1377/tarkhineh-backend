import { Cart } from '../entities/cart.js';
import {
  InvalidCartLifecyclePolicyConfigDomainError,
  type CartLifecyclePolicyConfigErrorReason,
} from '../errors/invalid-cart-lifecycle-policy-config.error.js';
import {
  InvalidCartLifecyclePolicyDateDomainError,
  type CartLifecyclePolicyDateField,
} from '../errors/invalid-cart-lifecycle-policy-date.error.js';

export interface CartLifecyclePolicyConfig {
  readonly abandonmentAfterSeconds: number;
  readonly expirationAfterSeconds: number;
}

export class CartLifecyclePolicy {
  constructor(private readonly config: CartLifecyclePolicyConfig) {
    this.validateConfig();
  }

  shouldBeAbandoned(cart: Cart, now: Date): boolean {
    if (!cart.isActive()) {
      return false;
    }

    return this.hasExceededInactivityThreshold(
      cart.lastActivityAt,
      now,
      this.config.abandonmentAfterSeconds,
    );
  }

  shouldBeExpired(cart: Cart, now: Date): boolean {
    if (!cart.isActive() && !cart.isAbandoned()) {
      return false;
    }

    return this.hasExceededInactivityThreshold(
      cart.lastActivityAt,
      now,
      this.config.expirationAfterSeconds,
    );
  }

  getAbandonmentCutoff(now: Date): Date {
    this.assertValidDate(now, 'now');

    return new Date(
      now.getTime() - this.config.abandonmentAfterSeconds * 1_000,
    );
  }

  getExpirationCutoff(now: Date): Date {
    this.assertValidDate(now, 'now');

    return new Date(now.getTime() - this.config.expirationAfterSeconds * 1_000);
  }

  private hasExceededInactivityThreshold(
    lastActivityAt: Date,
    now: Date,
    thresholdSeconds: number,
  ): boolean {
    this.assertValidDate(lastActivityAt, 'lastActivityAt');
    this.assertValidDate(now, 'now');

    const elapsedMilliseconds = now.getTime() - lastActivityAt.getTime();

    return elapsedMilliseconds >= thresholdSeconds * 1_000;
  }

  private validateConfig(): void {
    if (!this.config || typeof this.config !== 'object') {
      this.throwInvalidConfig('CONFIG_INVALID');
    }

    const { abandonmentAfterSeconds, expirationAfterSeconds } = this.config;

    if (
      !Number.isSafeInteger(abandonmentAfterSeconds) ||
      abandonmentAfterSeconds <= 0
    ) {
      this.throwInvalidConfig('ABANDONMENT_THRESHOLD_INVALID');
    }

    if (
      !Number.isSafeInteger(expirationAfterSeconds) ||
      expirationAfterSeconds <= 0
    ) {
      this.throwInvalidConfig('EXPIRATION_THRESHOLD_INVALID');
    }

    if (expirationAfterSeconds <= abandonmentAfterSeconds) {
      this.throwInvalidConfig('EXPIRATION_MUST_EXCEED_ABANDONMENT');
    }
  }

  private assertValidDate(
    date: Date,
    field: CartLifecyclePolicyDateField,
  ): void {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      throw new InvalidCartLifecyclePolicyDateDomainError(field);
    }
  }

  private throwInvalidConfig(
    reason: CartLifecyclePolicyConfigErrorReason,
  ): never {
    throw new InvalidCartLifecyclePolicyConfigDomainError(reason);
  }
}
