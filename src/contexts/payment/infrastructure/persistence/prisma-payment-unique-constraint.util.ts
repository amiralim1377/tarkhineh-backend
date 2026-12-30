import { Prisma } from '../../../../generated/prisma/client.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeIdentifier(value: unknown): string {
  return typeof value === 'string'
    ? value.replaceAll('"', '').toLowerCase()
    : '';
}

function matchesConstraint(
  candidate: unknown,
  constraintIndexName: string,
  requiredFields: readonly string[],
): boolean {
  const normalizedIndex = constraintIndexName.toLowerCase();
  if (Array.isArray(candidate)) {
    const normalizedFields = candidate.map(normalizeIdentifier);
    return requiredFields.every((field) =>
      normalizedFields.includes(field.toLowerCase()),
    );
  }

  if (typeof candidate === 'string') {
    const normalized = normalizeIdentifier(candidate);
    if (normalized.includes(normalizedIndex)) {
      return true;
    }
    return requiredFields.every((field) =>
      normalized.includes(field.toLowerCase()),
    );
  }

  return false;
}

export function isPaymentUniqueConstraintViolation(
  error: unknown,
  constraintIndexName: string,
  requiredFields: readonly string[],
): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }

  const meta = isRecord(error.meta) ? error.meta : undefined;
  const driverAdapterError = isRecord(meta?.driverAdapterError)
    ? meta.driverAdapterError
    : undefined;
  const cause = isRecord(driverAdapterError?.cause)
    ? driverAdapterError.cause
    : undefined;
  const constraint = isRecord(cause?.constraint) ? cause.constraint : undefined;

  const candidates: unknown[] = [
    meta?.target,
    constraint?.fields,
    constraint?.index,
    cause?.originalMessage,
    cause?.message,
    error.message,
  ];

  return candidates.some((candidate) =>
    matchesConstraint(candidate, constraintIndexName, requiredFields),
  );
}

export function isAnyUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
