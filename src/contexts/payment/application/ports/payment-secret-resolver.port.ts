export const PAYMENT_SECRET_RESOLVER_PORT = Symbol(
  'PAYMENT_SECRET_RESOLVER_PORT',
);

export interface CredentialResolutionScope {
  readonly organizationId: string;
  readonly credentialVersion?: number | null;
}

export interface ResolvedGatewayCredentials {
  readonly merchantKey: string;
  readonly callbackSigningSecret?: string;
  readonly credentialVersion?: number;
}

/**
 * Resolves gateway credentials strictly from tenant-scoped allowlisted
 * environment variables (ADR-016). Never persists, logs, or returns secret
 * values or env var names.
 */
export interface PaymentSecretResolverPort {
  hasCredential(
    credentialSecretRef: string,
    scope: CredentialResolutionScope,
  ): boolean;

  resolveCredential(
    credentialSecretRef: string,
    scope: CredentialResolutionScope,
  ): ResolvedGatewayCredentials | null;
}
