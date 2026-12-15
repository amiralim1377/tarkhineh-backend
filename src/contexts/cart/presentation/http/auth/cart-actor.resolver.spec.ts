import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticationStrategy } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { GuestCartSessionCsrfInvalidError } from '../../../application/errors/guest-cart-session-csrf-invalid.error.js';
import { GuestCartSessionInvalidError } from '../../../application/errors/guest-cart-session-invalid.error.js';
import { GuestCartSessionAuthenticator } from '../../../application/services/guest-cart-session-authenticator.service.js';
import { CartActorResolver } from './cart-actor.resolver.js';

describe('CartActorResolver', () => {
  function createResolver(options?: {
    bearerPrincipal?: { userId: string } | null;
    cookiePrincipal?: { userId: string } | null;
  }) {
    const bearerStrategy: AuthenticationStrategy = {
      authType: AuthType.Bearer,
      authenticate: vi
        .fn()
        .mockResolvedValue(options?.bearerPrincipal ?? null),
    };
    const cookieStrategy: AuthenticationStrategy = {
      authType: AuthType.Cookie,
      authenticate: vi
        .fn()
        .mockResolvedValue(options?.cookiePrincipal ?? null),
    };

    const authenticator = {
      authenticate: vi.fn(),
    } as unknown as GuestCartSessionAuthenticator;

    return {
      resolver: new CartActorResolver(
        [bearerStrategy, cookieStrategy],
        authenticator,
      ),
      authenticator,
    };
  }

  it('authenticates Bearer customer and fails closed on invalid Bearer token', async () => {
    const { resolver } = createResolver({
      bearerPrincipal: { userId: 'user-1' },
    });

    const actor = await resolver.resolveActor(
      {
        headers: { authorization: 'Bearer valid-jwt' },
      } as unknown as Request,
      { requireCsrfOnGuestWrite: true },
    );

    expect(actor).toEqual({ type: 'CUSTOMER', customerId: 'user-1' });

    const { resolver: failingResolver } = createResolver({
      bearerPrincipal: null,
    });

    await expect(
      failingResolver.resolveActor(
        {
          headers: { authorization: 'Bearer invalid-jwt' },
        } as unknown as Request,
        { requireCsrfOnGuestWrite: true },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns NEW_GUEST when no auth or guest cookie is present', async () => {
    const { resolver } = createResolver();

    const actor = await resolver.resolveActor(
      { headers: {} } as unknown as Request,
      { requireCsrfOnGuestWrite: true },
    );

    expect(actor).toEqual({ type: 'NEW_GUEST' });
  });

  it('validates guest cookie and CSRF header on guest writes', async () => {
    const { resolver, authenticator } = createResolver();
    vi.mocked(authenticator.authenticate).mockResolvedValue({
      id: 'session-1',
      guestId: 'guest-1',
      tokenHash: 'hash',
      csrfTokenHash: 'csrf-hash',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      revocationReason: null,
      lastUsedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const actor = await resolver.resolveActor(
      {
        headers: {
          cookie: `cart_guest_session=${'A'.repeat(43)}`,
          'x-csrf-token': 'B'.repeat(43),
        },
      } as unknown as Request,
      { requireCsrfOnGuestWrite: true },
    );

    expect(actor).toEqual({
      type: 'GUEST',
      guestId: 'guest-1',
      sessionId: 'session-1',
    });
    expect(authenticator.authenticate).toHaveBeenCalledWith({
      rawSessionToken: 'A'.repeat(43),
      rawCsrfToken: 'B'.repeat(43),
      requireCsrf: true,
    });

    vi.mocked(authenticator.authenticate).mockRejectedValueOnce(
      new GuestCartSessionCsrfInvalidError(),
    );

    await expect(
      resolver.resolveActor(
        {
          headers: {
            cookie: `cart_guest_session=${'A'.repeat(43)}`,
          },
        } as unknown as Request,
        { requireCsrfOnGuestWrite: true },
      ),
    ).rejects.toThrow(GuestCartSessionCsrfInvalidError);

    vi.mocked(authenticator.authenticate).mockRejectedValueOnce(
      new GuestCartSessionInvalidError(),
    );

    await expect(
      resolver.resolveActor(
        {
          headers: {
            cookie: 'cart_guest_session=bad',
          },
        } as unknown as Request,
        { requireCsrfOnGuestWrite: false },
      ),
    ).rejects.toThrow(GuestCartSessionInvalidError);
  });
});
