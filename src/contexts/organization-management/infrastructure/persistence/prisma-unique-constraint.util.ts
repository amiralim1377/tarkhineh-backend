import { Prisma } from '../../../../generated/prisma/client.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeIdentifier(value: unknown): string {
  return typeof value === 'string' ? value.replaceAll('"', '') : '';
}

function matchesAllFields(
  candidate: unknown,
  requiredFields: readonly string[],
): boolean {
  if (Array.isArray(candidate)) {
    const normalizedFields = candidate.map(normalizeIdentifier);
    return requiredFields.every((field) => normalizedFields.includes(field));
  }

  if (typeof candidate === 'string') {
    const normalized = normalizeIdentifier(candidate);
    return requiredFields.every((field) => normalized.includes(field));
  }

  return false;
}

export function isPrismaUniqueConstraintForFields(
  error: unknown,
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
  ];

  return candidates.some((candidate) =>
    matchesAllFields(candidate, requiredFields),
  );
}
