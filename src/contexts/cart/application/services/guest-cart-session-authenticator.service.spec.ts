import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Clock } from '../../../../shared/application/ports/clock.port.js';
import type { SecureTokenFactory } from '../../../../shared/application/ports/secure-token-factory.port.js';
import { GuestCartSessionCsrfInvalidError } from '../errors/guest-cart-session-csrf-invalid.error.js';
import { GuestCartSessionInvalidError } from '../errors/guest-cart-session-invalid.error.js';
import type {
  GuestCartSessionRecord,
  GuestCartSessionRepository,
} from '../ports/guest-cart-session.repository.port.js';
import { GuestCartSessionAuthenticator } from './guest-cart-session-authenticator.service.js';

const VALID_SESSION_TOKEN = 'A'.repeat(43);
const VALID_CSRF_TOKEN = 'B'.repeat(43);
const OTHER_CSRF_TOKEN = 'C'.repeat(43);

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function createSessionRecord(
  overrides: Partial<GuestCartSessionRecord> = {},
): GuestCartSessionRecord {
  return {
    id: 'session-1',
    guestId: 'guest-1',
    tokenHash: sha256(VALID_SESSION_TOKEN),
    csrfTokenHash: sha256(VALID_CSRF_TOKEN),
    expiresAt: new Date('2026-12-15T00:00:00.000Z'),
    revokedAt: null,
    revocationReason: null,
    lastUsedAt: null,
    createdAt: new Date('2026-12-08T00:00:00.000Z'),
    updatedAt: new Date('2026-12-08T00:00:00.000Z'),
    ...overrides,
  };
}

describe('GuestCartSessionAuthenticator', () => {
  const now = new Date('2026-12-08T12:00:00.000Z');
  const clock: Clock = { now: () => now };
  const tokenFactory: SecureTokenFactory = {
    create: vi.fn(() => ({
      rawToken: VALID_SESSION_TOKEN,
      tokenHash: sha256(VALID_SESSION_TOKEN),
    })),
    hash: (raw: string) => sha256(raw),
  };

  function createSut(repoOverrides: Partial<GuestCartSessionRepository> = {}) {
    const repo: GuestCartSessionRepository = {
      findByTokenHash: vi.fn().mockResolvedValue(createSessionRecord()),
      create: vi.fn(),
      touchLastUsed: vi.fn(),
      revoke: vi.fn(),
      revokeByGuestId: vi.fn(),
      ...repoOverrides,
    };

    const authenticator = new GuestCartSessionAuthenticator(
      repo,
      tokenFactory,
      { ttlSeconds: 604800 },
      clock,
    );

    return { authenticator, repo };
  }

  it('rejects malformed, missing, revoked, and expired guest session tokens', async () => {
    const { authenticator, repo } = createSut();

    await expect(
      authenticator.authenticate({
        rawSessionToken: 'short-invalid',
        requireCsrf: false,
      }),
    ).rejects.toThrow(GuestCartSessionInvalidError);

    vi.mocked(repo.findByTokenHash).mockResolvedValueOnce(null);
    await expect(
      authenticator.authenticate({
        rawSessionToken: VALID_SESSION_TOKEN,
        requireCsrf: false,
      }),
    ).rejects.toThrow(GuestCartSessionInvalidError);

    vi.mocked(repo.findByTokenHash).mockResolvedValueOnce(
      createSessionRecord({ revokedAt: new Date('2026-12-08T10:00:00.000Z') }),
    );
    await expect(
      authenticator.authenticate({
        rawSessionToken: VALID_SESSION_TOKEN,
        requireCsrf: false,
      }),
    ).rejects.toThrow(GuestCartSessionInvalidError);

    vi.mocked(repo.findByTokenHash).mockResolvedValueOnce(
      createSessionRecord({ expiresAt: new Date('2026-12-08T11:59:59.000Z') }),
    );
    await expect(
      authenticator.authenticate({
        rawSessionToken: VALID_SESSION_TOKEN,
        requireCsrf: false,
      }),
    ).rejects.toThrow(GuestCartSessionInvalidError);
  });

  it('enforces CSRF token validation when requireCsrf is true', async () => {
    const { authenticator } = createSut();

    await expect(
      authenticator.authenticate({
        rawSessionToken: VALID_SESSION_TOKEN,
        requireCsrf: true,
      }),
    ).rejects.toThrow(GuestCartSessionCsrfInvalidError);

    await expect(
      authenticator.authenticate({
        rawSessionToken: VALID_SESSION_TOKEN,
        rawCsrfToken: OTHER_CSRF_TOKEN,
        requireCsrf: true,
      }),
    ).rejects.toThrow(GuestCartSessionCsrfInvalidError);

    const session = await authenticator.authenticate({
      rawSessionToken: VALID_SESSION_TOKEN,
      rawCsrfToken: VALID_CSRF_TOKEN,
      requireCsrf: true,
    });

    expect(session.guestId).toBe('guest-1');
  });

  it('prepares a new session with hashed credentials and configured TTL', () => {
    const { authenticator } = createSut();
    const prepared = authenticator.prepareNewSession();

    expect(prepared.guestId).toBeTruthy();
    expect(prepared.sessionId).toBeTruthy();
    expect(prepared.guestId).not.toBe(prepared.issuedSession.rawSessionToken);
    expect(prepared.recordInput.expiresAt).toEqual(
      new Date(now.getTime() + 604800 * 1000),
    );
  });
});
