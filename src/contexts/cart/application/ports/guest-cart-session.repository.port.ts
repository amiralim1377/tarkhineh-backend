import type { GuestCartSessionRevocationReason } from '../types/guest-cart-session-revocation-reason.type.js';
export const GUEST_CART_SESSION_REPOSITORY_PORT = Symbol(
  'GUEST_CART_SESSION_REPOSITORY_PORT',
);

export interface GuestCartSessionRecord {
  readonly id: string;
  readonly guestId: string;
  readonly tokenHash: string;
  readonly csrfTokenHash: string;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
  readonly revocationReason: GuestCartSessionRevocationReason | null;
  readonly lastUsedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateGuestCartSessionInput {
  readonly id: string;
  readonly guestId: string;
  readonly tokenHash: string;
  readonly csrfTokenHash: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
}

export interface GuestCartSessionRepository {
  findByTokenHash(tokenHash: string): Promise<GuestCartSessionRecord | null>;

  create(input: CreateGuestCartSessionInput): Promise<GuestCartSessionRecord>;

  touchLastUsed(sessionId: string, usedAt: Date): Promise<void>;

  revoke(
    sessionId: string,
    reason: GuestCartSessionRevocationReason,
    revokedAt: Date,
  ): Promise<void>;

  revokeByGuestId(
    guestId: string,
    reason: GuestCartSessionRevocationReason,
    revokedAt: Date,
  ): Promise<void>;
}
