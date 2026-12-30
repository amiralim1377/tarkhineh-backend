import { Injectable } from '@nestjs/common';

import type {
  PaymentSecretResolverPort,
  ResolvedGatewayCredentials,
} from '../../application/ports/payment-secret-resolver.port.js';

const ALLOWLIST_REF_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/;
const ENV_PREFIX = 'PAYMENT_CREDENTIAL_';

/**
 * Environment-variable-backed credential resolver for V1 (ADR-016).
 *
 * Strictly restricts lookup to `PAYMENT_CREDENTIAL_<REF>` where `<REF>` matches
 * `/^[A-Z][A-Z0-9_]{2,63}$/`. Never exposes env var names, logical refs, or
 * credential values in errors, API responses, or logs.
 */
@Injectable()
export class EnvPaymentSecretResolver implements PaymentSecretResolverPort {
  hasCredential(credentialSecretRef: string): boolean {
    return this.resolveCredential(credentialSecretRef) !== null;
  }

  resolveCredential(
    credentialSecretRef: string,
  ): ResolvedGatewayCredentials | null {
    if (!ALLOWLIST_REF_PATTERN.test(credentialSecretRef)) {
      return null;
    }

    const envKey = `${ENV_PREFIX}${credentialSecretRef}`;
    const raw = process.env[envKey];
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return null;
    }

    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if (
          typeof parsed.merchantKey === 'string' &&
          parsed.merchantKey.trim().length > 0
        ) {
          return {
            merchantKey: parsed.merchantKey.trim(),
            callbackSigningSecret:
              typeof parsed.callbackSigningSecret === 'string' &&
              parsed.callbackSigningSecret.trim().length > 0
                ? parsed.callbackSigningSecret.trim()
                : undefined,
          };
        }
        return null;
      } catch {
        return null;
      }
    }

    return { merchantKey: trimmed };
  }
}
