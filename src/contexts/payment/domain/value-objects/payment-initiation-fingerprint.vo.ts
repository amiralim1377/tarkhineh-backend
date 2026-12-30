import { createHash, timingSafeEqual } from 'node:crypto';

export interface PaymentInitiationFingerprintInput {
  readonly organizationId: string;
  readonly orderId: string;
  readonly customerId: string;
  readonly selectedMerchantAccountId: string | null;
  readonly allowAutomaticFallback: boolean;
}

export function normalizeInitiationFallbackFlag(
  selectedMerchantAccountId: string | null,
  allowAutomaticFallback?: boolean,
): boolean {
  return selectedMerchantAccountId === null
    ? (allowAutomaticFallback ?? true)
    : false;
}

export function computePaymentInitiationFingerprintV2(
  input: PaymentInitiationFingerprintInput,
): string {
  const canonical = JSON.stringify({
    v: 2,
    organizationId: input.organizationId,
    orderId: input.orderId,
    customerId: input.customerId,
    selectedMerchantAccountId: input.selectedMerchantAccountId,
    allowAutomaticFallback: normalizeInitiationFallbackFlag(
      input.selectedMerchantAccountId,
      input.allowAutomaticFallback,
    ),
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function computeLegacyPaymentInitiationFingerprintV1(input: {
  readonly orderId: string;
  readonly customerId: string;
  readonly selectedMerchantAccountId: string | null;
}): string {
  const canonical = JSON.stringify({
    orderId: input.orderId,
    customerId: input.customerId,
    selectedMerchantAccountId: input.selectedMerchantAccountId,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function matchesInitiationFingerprint(params: {
  readonly storedFingerprint: string;
  readonly fingerprintVersion: number;
  readonly request: PaymentInitiationFingerprintInput;
}): boolean {
  const expected =
    params.fingerprintVersion === 1
      ? computeLegacyPaymentInitiationFingerprintV1({
          orderId: params.request.orderId,
          customerId: params.request.customerId,
          selectedMerchantAccountId: params.request.selectedMerchantAccountId,
        })
      : computePaymentInitiationFingerprintV2(params.request);

  const a = Buffer.from(params.storedFingerprint, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
