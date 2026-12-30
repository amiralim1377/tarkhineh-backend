import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import type {
  GatewayCallbackValidationResult,
  GatewayCapabilities,
  GatewayInitiationResult,
  GatewayRefundResult,
  GatewayVerificationResult,
  InitiateGatewayPaymentInput,
  InquireGatewayRefundInput,
  PaymentGatewayPort,
  RefundGatewayPaymentInput,
  ValidateGatewayCallbackInput,
  VerifyGatewayPaymentInput,
} from '../../application/ports/payment-gateway.port.js';
import {
  MERCHANT_ACCOUNT_ENVIRONMENT,
  PAYMENT_CURRENCY,
} from '../../domain/types/payment.types.js';

export interface FakePaymentScenario {
  readonly initiateOutcome?: GatewayInitiationResult;
  readonly verifyOutcome?: GatewayVerificationResult;
  readonly inquireOutcome?: GatewayVerificationResult;
  readonly refundOutcome?: GatewayRefundResult;
  readonly inquireRefundOutcome?: GatewayRefundResult;
}

/**
 * Deterministic development/test PaymentGatewayPort implementation.
 *
 * Registered ONLY outside production (`NODE_ENV !== 'production'`). Allows
 * testing every settlement, definitive-failure, UNKNOWN/timeout, amount-mismatch,
 * callback-verification, and full/partial/unsupported refund workflow without
 * external bank credentials.
 */
@Injectable()
export class FakePaymentGatewayAdapter implements PaymentGatewayPort {
  readonly provider = 'FAKE';

  private _capabilities: GatewayCapabilities = {
    supportsInitiation: true,
    supportsVerification: true,
    supportsInquiry: true,
    supportsFullRefund: true,
    supportsPartialRefund: true,
    supportsWebhook: true,
    supportsCallbackSignatureValidation: true,
    supportedCurrencies: [PAYMENT_CURRENCY.TOMAN],
    supportedEnvironments: [MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX],
  };

  private readonly scenariosByKey = new Map<string, FakePaymentScenario>();
  private readonly defaultTransactions = new Map<
    string,
    {
      readonly providerTransactionId: string;
      readonly amountInToman: number;
      readonly currency: 'TOMAN';
    }
  >();

  get capabilities(): GatewayCapabilities {
    return this._capabilities;
  }

  /** Test/dev hook: override adapter capabilities (e.g. simulate non-refundable PSP). */
  setCapabilities(overrides: Partial<GatewayCapabilities>): void {
    this._capabilities = { ...this._capabilities, ...overrides };
  }

  /** Test/dev hook: configure deterministic behavior by merchantAccountId, attemptId, or refundId. */
  setScenario(key: string, scenario: FakePaymentScenario): void {
    this.scenariosByKey.set(key, scenario);
  }

  resetScenarios(): void {
    this.scenariosByKey.clear();
    this.defaultTransactions.clear();
    this._capabilities = {
      supportsInitiation: true,
      supportsVerification: true,
      supportsInquiry: true,
      supportsFullRefund: true,
      supportsPartialRefund: true,
      supportsWebhook: true,
      supportsCallbackSignatureValidation: true,
      supportedCurrencies: [PAYMENT_CURRENCY.TOMAN],
      supportedEnvironments: [MERCHANT_ACCOUNT_ENVIRONMENT.SANDBOX],
    };
  }

  async initiatePayment(
    input: InitiateGatewayPaymentInput,
  ): Promise<GatewayInitiationResult> {
    const scenario =
      this.scenariosByKey.get(input.attemptId) ??
      this.scenariosByKey.get(input.merchantAccountId);
    if (scenario?.initiateOutcome) {
      return scenario.initiateOutcome;
    }

    const txId = `fake_tx_${input.attemptId}`;
    this.defaultTransactions.set(input.attemptId, {
      providerTransactionId: txId,
      amountInToman: input.amountInToman,
      currency: input.currency,
    });

    const redirect = new URL(input.callbackUrl);
    redirect.searchParams.set('provider', this.provider);
    redirect.searchParams.set('attemptId', input.attemptId);
    redirect.searchParams.set('txId', txId);
    redirect.searchParams.set('token', input.callbackToken);

    return {
      outcome: 'AWAITING_CUSTOMER',
      redirectUrl: redirect.toString(),
      providerTransactionId: txId,
      providerReference: `fake_ref_${input.attemptId.slice(0, 12)}`,
    };
  }

  async verifyPayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<GatewayVerificationResult> {
    const scenario =
      this.scenariosByKey.get(input.attemptId) ??
      this.scenariosByKey.get(input.merchantAccountId);
    if (scenario?.verifyOutcome) {
      return scenario.verifyOutcome;
    }

    const known = this.defaultTransactions.get(input.attemptId);
    const txId =
      input.providerTransactionId ??
      known?.providerTransactionId ??
      `fake_tx_${input.attemptId}`;

    return {
      outcome: 'SUCCEEDED',
      providerTransactionId: txId,
      providerReference:
        input.providerReference ?? `fake_ref_${input.attemptId.slice(0, 12)}`,
      verifiedAmountInToman:
        known?.amountInToman ?? input.expectedAmountInToman,
      verifiedCurrency: known?.currency ?? input.expectedCurrency,
      verifiedAt: new Date(),
    };
  }

  async inquirePayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<GatewayVerificationResult> {
    const scenario =
      this.scenariosByKey.get(input.attemptId) ??
      this.scenariosByKey.get(input.merchantAccountId);
    if (scenario?.inquireOutcome) {
      return scenario.inquireOutcome;
    }
    return this.verifyPayment(input);
  }

  async refundPayment(
    input: RefundGatewayPaymentInput,
  ): Promise<GatewayRefundResult> {
    if (
      input.isPartialRefund
        ? !this._capabilities.supportsPartialRefund
        : !this._capabilities.supportsFullRefund
    ) {
      return {
        outcome: 'UNSUPPORTED',
        reason: 'Fake gateway configured without required refund capability.',
      };
    }

    const scenario =
      this.scenariosByKey.get(input.refundId) ??
      this.scenariosByKey.get(input.merchantAccountId);
    if (scenario?.refundOutcome) {
      return scenario.refundOutcome;
    }

    return {
      outcome: 'SUCCEEDED',
      providerRefundReference: `fake_rfd_${input.refundId}`,
      completedAt: new Date(),
    };
  }

  async inquireRefund(
    input: InquireGatewayRefundInput,
  ): Promise<GatewayRefundResult> {
    const scenario =
      this.scenariosByKey.get(input.refundId) ??
      this.scenariosByKey.get(input.merchantAccountId);
    if (scenario?.inquireRefundOutcome) {
      return scenario.inquireRefundOutcome;
    }

    return {
      outcome: 'SUCCEEDED',
      providerRefundReference:
        input.providerRefundReference ?? `fake_rfd_${input.refundId}`,
      completedAt: new Date(),
    };
  }

  validateCallback(
    input: ValidateGatewayCallbackInput,
  ): GatewayCallbackValidationResult {
    const attemptId =
      typeof input.query.attemptId === 'string'
        ? input.query.attemptId.trim()
        : typeof input.body.attemptId === 'string'
          ? input.body.attemptId.trim()
          : null;
    const providerTransactionId =
      typeof input.query.txId === 'string'
        ? input.query.txId.trim()
        : typeof input.body.txId === 'string'
          ? input.body.txId.trim()
          : null;
    const eventId =
      typeof input.body.eventId === 'string'
        ? input.body.eventId.trim()
        : typeof input.query.eventId === 'string'
          ? input.query.eventId.trim()
          : null;

    if (!attemptId) {
      return {
        valid: false,
        attemptId: null,
        providerTransactionId: null,
        providerReference: null,
        deduplicationKey: null,
        eventKind: 'CALLBACK',
        reasonCode: 'MISSING_ATTEMPT_ID',
      };
    }

    // Support either HMAC signature header (webhooks) or hashed callbackToken (redirect callbacks).
    const signatureHeader = input.headers['x-fake-signature'];
    if (
      typeof signatureHeader === 'string' &&
      input.credentials.callbackSigningSecret
    ) {
      const expectedSig = createHmac(
        'sha256',
        input.credentials.callbackSigningSecret,
      )
        .update(`${attemptId}:${providerTransactionId ?? ''}:${eventId ?? ''}`)
        .digest('hex');
      const providedBuf = Buffer.from(signatureHeader.trim());
      const expectedBuf = Buffer.from(expectedSig);
      const valid =
        providedBuf.length === expectedBuf.length &&
        timingSafeEqual(providedBuf, expectedBuf);
      return {
        valid,
        attemptId,
        providerTransactionId,
        providerReference: null,
        deduplicationKey:
          eventId ?? `webhook:${attemptId}:${providerTransactionId ?? 'none'}`,
        eventKind: 'WEBHOOK',
        reasonCode: valid ? null : 'INVALID_SIGNATURE',
      };
    }

    const rawToken =
      typeof input.query.token === 'string'
        ? input.query.token
        : typeof input.body.token === 'string'
          ? input.body.token
          : null;
    if (!rawToken || !input.expectedCallbackTokenHash) {
      return {
        valid: false,
        attemptId,
        providerTransactionId,
        providerReference: null,
        deduplicationKey: null,
        eventKind: 'CALLBACK',
        reasonCode: 'MISSING_CALLBACK_TOKEN',
      };
    }

    const computedHash = createHash('sha256').update(rawToken).digest('hex');
    const a = Buffer.from(computedHash);
    const b = Buffer.from(input.expectedCallbackTokenHash);
    const valid = a.length === b.length && timingSafeEqual(a, b);

    return {
      valid,
      attemptId,
      providerTransactionId,
      providerReference: null,
      deduplicationKey:
        eventId ?? `callback:${attemptId}:${providerTransactionId ?? 'none'}`,
      eventKind: 'CALLBACK',
      reasonCode: valid ? null : 'INVALID_CALLBACK_TOKEN',
    };
  }
}
