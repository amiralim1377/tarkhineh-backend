import { Injectable } from '@nestjs/common';

import { PaymentGatewayNotRegisteredError } from '../../application/errors/payment-application.errors.js';
import type {
  PaymentGatewayPort,
  PaymentGatewayRegistry,
} from '../../application/ports/payment-gateway.port.js';

@Injectable()
export class DefaultPaymentGatewayRegistry implements PaymentGatewayRegistry {
  private readonly adapters = new Map<string, PaymentGatewayPort>();

  register(adapter: PaymentGatewayPort): void {
    const key = adapter.provider.trim().toUpperCase();
    if (this.adapters.has(key)) {
      throw new Error(`Duplicate payment gateway adapter registered: "${key}".`);
    }
    this.adapters.set(key, adapter);
  }

  getAdapter(provider: string): PaymentGatewayPort {
    const key = provider.trim().toUpperCase();
    const adapter = this.adapters.get(key);
    if (!adapter) {
      throw new PaymentGatewayNotRegisteredError(key);
    }
    return adapter;
  }

  findAdapter(provider: string): PaymentGatewayPort | null {
    return this.adapters.get(provider.trim().toUpperCase()) ?? null;
  }

  listRegisteredProviders(): readonly string[] {
    return [...this.adapters.keys()].sort();
  }
}
