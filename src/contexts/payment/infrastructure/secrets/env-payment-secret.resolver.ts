import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  CredentialResolutionScope,
  PaymentSecretResolverPort,
  ResolvedGatewayCredentials,
} from '../../application/ports/payment-secret-resolver.port.js';

const ALLOWLIST_REF_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/;
const ENV_PREFIX = 'PAYMENT_CREDENTIAL_';
const ORG_ENV_PREFIX = 'PAYMENT_CREDENTIAL_ORG_';

export interface EnvPaymentSecretResolverOptions {
  readonly requireExplicitTenantBinding?: boolean;
}

function normalizeOrganizationEnvToken(organizationId: string): string {
  return organizationId
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Environment-variable-backed credential resolver for V1 (ADR-016).
 *
 * Version-aware lookup order for `(organizationId, ref, version = N)`:
 * 1. `PAYMENT_CREDENTIAL_ORG_<NORMALIZED_ORG_ID>__<REF>__V<N>`
 * 2. `PAYMENT_CREDENTIAL_<REF>__V<N>`
 * 3. `PAYMENT_CREDENTIAL_ORG_<NORMALIZED_ORG_ID>__<REF>` (with JSON `versions["N"]`,
 *    JSON explicit `version === N`, or bare string when `N === 1`)
 * 4. `PAYMENT_CREDENTIAL_<REF>` (same strict version + tenant rules; shared global
 *    secrets must bind `organizationId` in JSON in production/strict mode)
 *
 * Never exposes env variable names, logical refs, or secret values in errors, API responses, or logs.
 */
@Injectable()
export class EnvPaymentSecretResolver implements PaymentSecretResolverPort {
  private readonly requireExplicitTenantBinding: boolean;

  constructor(
    @Optional()
    @Inject(ConfigService)
    configService?: ConfigService,
    @Optional()
    options?: EnvPaymentSecretResolverOptions,
  ) {
    if (options?.requireExplicitTenantBinding !== undefined) {
      this.requireExplicitTenantBinding = options.requireExplicitTenantBinding;
    } else {
      const nodeEnv =
        configService?.get<string>('NODE_ENV') ?? process.env.NODE_ENV;
      this.requireExplicitTenantBinding = nodeEnv === 'production';
    }
  }

  hasCredential(
    credentialSecretRef: string,
    scope: CredentialResolutionScope,
  ): boolean {
    return this.resolveCredential(credentialSecretRef, scope) !== null;
  }

  resolveCredential(
    credentialSecretRef: string,
    scope: CredentialResolutionScope,
  ): ResolvedGatewayCredentials | null {
    if (!ALLOWLIST_REF_PATTERN.test(credentialSecretRef)) {
      return null;
    }

    const organizationId = scope?.organizationId?.trim() ?? '';
    if (organizationId.length === 0) {
      return null;
    }

    const targetVersion =
      scope.credentialVersion === undefined || scope.credentialVersion === null
        ? 1
        : scope.credentialVersion;
    if (!Number.isSafeInteger(targetVersion) || targetVersion < 1) {
      return null;
    }

    const orgToken = normalizeOrganizationEnvToken(organizationId);
    const versionSuffix = `__V${targetVersion}`;

    if (orgToken.length > 0) {
      const versionedNamespacedKey = `${ORG_ENV_PREFIX}${orgToken}__${credentialSecretRef}${versionSuffix}`;
      const versionedNamespacedRaw = process.env[versionedNamespacedKey];
      if (
        typeof versionedNamespacedRaw === 'string' &&
        versionedNamespacedRaw.trim().length > 0
      ) {
        return this.parseAndAuthorizeRawSecret(
          versionedNamespacedRaw,
          organizationId,
          { isNamespaced: true, targetVersion, keyExplicitlyVersioned: true },
        );
      }
    }

    const versionedGlobalKey = `${ENV_PREFIX}${credentialSecretRef}${versionSuffix}`;
    const versionedGlobalRaw = process.env[versionedGlobalKey];
    if (
      typeof versionedGlobalRaw === 'string' &&
      versionedGlobalRaw.trim().length > 0
    ) {
      return this.parseAndAuthorizeRawSecret(
        versionedGlobalRaw,
        organizationId,
        { isNamespaced: false, targetVersion, keyExplicitlyVersioned: true },
      );
    }

    if (orgToken.length > 0) {
      const namespacedKey = `${ORG_ENV_PREFIX}${orgToken}__${credentialSecretRef}`;
      const namespacedRaw = process.env[namespacedKey];
      if (
        typeof namespacedRaw === 'string' &&
        namespacedRaw.trim().length > 0
      ) {
        return this.parseAndAuthorizeRawSecret(namespacedRaw, organizationId, {
          isNamespaced: true,
          targetVersion,
          keyExplicitlyVersioned: false,
        });
      }
    }

    const envKey = `${ENV_PREFIX}${credentialSecretRef}`;
    const raw = process.env[envKey];
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return null;
    }

    return this.parseAndAuthorizeRawSecret(raw, organizationId, {
      isNamespaced: false,
      targetVersion,
      keyExplicitlyVersioned: false,
    });
  }

  private parseAndAuthorizeRawSecret(
    raw: string,
    expectedOrganizationId: string,
    context: {
      readonly isNamespaced: boolean;
      readonly targetVersion: number;
      readonly keyExplicitlyVersioned: boolean;
    },
  ): ResolvedGatewayCredentials | null {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        if ('organizationId' in parsed) {
          if (
            typeof parsed.organizationId !== 'string' ||
            parsed.organizationId.trim() !== expectedOrganizationId
          ) {
            return null;
          }
        } else if (
          !context.isNamespaced &&
          this.requireExplicitTenantBinding
        ) {
          // In production / strict mode, shared global JSON secrets must bind organizationId.
          return null;
        }

        if (
          'versions' in parsed &&
          parsed.versions !== null &&
          typeof parsed.versions === 'object' &&
          !Array.isArray(parsed.versions)
        ) {
          const versionsMap = parsed.versions as Record<string, unknown>;
          const versionEntry = versionsMap[String(context.targetVersion)];
          if (versionEntry === undefined || versionEntry === null) {
            return null;
          }
          if (typeof versionEntry === 'string') {
            const key = versionEntry.trim();
            return key.length > 0
              ? { merchantKey: key, credentialVersion: context.targetVersion }
              : null;
          }
          if (typeof versionEntry === 'object' && !Array.isArray(versionEntry)) {
            return this.extractVersionedCredentialFields(
              versionEntry as Record<string, unknown>,
              context.targetVersion,
            );
          }
          return null;
        }

        if ('version' in parsed && parsed.version !== undefined) {
          if (
            typeof parsed.version !== 'number' ||
            parsed.version !== context.targetVersion
          ) {
            return null;
          }
        } else if (
          !context.keyExplicitlyVersioned &&
          context.targetVersion > 1
        ) {
          // Fail closed: an unversioned secret cannot authorize rotated versions > 1.
          return null;
        }

        return this.extractVersionedCredentialFields(
          parsed,
          context.targetVersion,
        );
      } catch {
        return null;
      }
    }

    if (!context.isNamespaced && this.requireExplicitTenantBinding) {
      // Unbound bare string secrets are disallowed in production / strict mode.
      return null;
    }

    if (!context.keyExplicitlyVersioned && context.targetVersion > 1) {
      return null;
    }

    return {
      merchantKey: trimmed,
      credentialVersion: context.targetVersion,
    };
  }

  private extractVersionedCredentialFields(
    obj: Record<string, unknown>,
    targetVersion: number,
  ): ResolvedGatewayCredentials | null {
    if (
      typeof obj.merchantKey === 'string' &&
      obj.merchantKey.trim().length > 0
    ) {
      return {
        merchantKey: obj.merchantKey.trim(),
        callbackSigningSecret:
          typeof obj.callbackSigningSecret === 'string' &&
          obj.callbackSigningSecret.trim().length > 0
            ? obj.callbackSigningSecret.trim()
            : undefined,
        credentialVersion: targetVersion,
      };
    }
    return null;
  }
}
