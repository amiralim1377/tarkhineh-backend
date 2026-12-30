export const PAYMENT_SECRET_RESOLVER_PORT = Symbol(
  'PAYMENT_SECRET_RESOLVER_PORT',
);

export interface ResolvedGatewayCredentials {
  readonly merchantKey: string;
  readonly callbackSigningSecret?: string;
}

/**
 * Resolves gateway credentials strictly from allowlisted environment variables
 * (ADR-016). Never persists, logs, or returns secret values or env var names.
 */
export interface PaymentSecretResolverPort {
  hasCredential(credentialSecretRef: string): boolean;

  resolveCredential(
    credentialSecretRef: string,
  ): ResolvedGatewayCredentials | null;
}
