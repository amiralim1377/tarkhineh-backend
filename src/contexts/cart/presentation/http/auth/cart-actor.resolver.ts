import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  AUTHENTICATION_STRATEGIES,
  type AuthenticationStrategy,
} from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { ACCESS_TOKEN_COOKIE_NAME } from '../../../../identity-access/presentation/http/auth/strategies/cookie-jwt.strategy.js';
import type { GuestCartSessionRecord } from '../../../application/ports/guest-cart-session.repository.js';
import type { IssuedGuestCartSession } from '../../../application/queries/cart.read-model.js';
import type { CartActor } from '../../../application/services/cart-actor.types.js';
import { GuestCartSessionAuthenticator } from '../../../application/services/guest-cart-session-authenticator.service.js';
import {
  CART_COOKIE_PATH,
  CART_GUEST_CSRF_COOKIE_NAME,
  CART_GUEST_SESSION_COOKIE_NAME,
} from './cart-cookie.constants.js';

function extractSingleCookie(
  cookieHeader: string | undefined,
  cookieName: string,
): { present: boolean; value: string | null } {
  if (!cookieHeader) {
    return { present: false, value: null };
  }

  let found = false;
  let value: string | null = null;

  for (const part of cookieHeader.split(';')) {
    const separatorIndex = part.indexOf('=');

    if (separatorIndex < 0) {
      continue;
    }

    const name = part.slice(0, separatorIndex).trim();

    if (name !== cookieName) {
      continue;
    }

    if (found) {
      return { present: true, value: null };
    }

    found = true;
    const rawValue = part.slice(separatorIndex + 1).trim();

    if (!rawValue) {
      return { present: true, value: null };
    }

    try {
      value = decodeURIComponent(rawValue);
    } catch {
      return { present: true, value: null };
    }

    if (!value) {
      return { present: true, value: null };
    }
  }

  return { present: found, value };
}

function getHeaderString(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') {
    return value;
  }

  return undefined;
}

@Injectable()
export class CartActorResolver {
  private readonly strategiesByType: ReadonlyMap<
    AuthType,
    AuthenticationStrategy
  >;

  constructor(
    @Inject(AUTHENTICATION_STRATEGIES)
    strategies: readonly AuthenticationStrategy[],
    private readonly guestSessionAuthenticator: GuestCartSessionAuthenticator,
  ) {
    const map = new Map<AuthType, AuthenticationStrategy>();

    for (const strategy of strategies) {
      map.set(strategy.authType, strategy);
    }

    this.strategiesByType = map;
  }

  async resolveActor(
    request: Request,
    options: { readonly requireCsrfOnGuestWrite: boolean },
  ): Promise<CartActor> {
    if (typeof request.headers.authorization === 'string') {
      const bearerStrategy = this.strategiesByType.get(AuthType.Bearer);
      const principal = bearerStrategy
        ? await bearerStrategy.authenticate(request)
        : null;

      if (!principal) {
        throw new UnauthorizedException();
      }

      return {
        type: 'CUSTOMER',
        customerId: principal.userId,
      };
    }

    const accessTokenCookie = extractSingleCookie(
      request.headers.cookie,
      ACCESS_TOKEN_COOKIE_NAME,
    );

    if (accessTokenCookie.present) {
      const cookieStrategy = this.strategiesByType.get(AuthType.Cookie);
      const principal = cookieStrategy
        ? await cookieStrategy.authenticate(request)
        : null;

      if (!principal) {
        throw new UnauthorizedException();
      }

      return {
        type: 'CUSTOMER',
        customerId: principal.userId,
      };
    }

    const guestCookie = extractSingleCookie(
      request.headers.cookie,
      CART_GUEST_SESSION_COOKIE_NAME,
    );

    if (!guestCookie.present) {
      return { type: 'NEW_GUEST' };
    }

    const session = await this.guestSessionAuthenticator.authenticate({
      rawSessionToken: guestCookie.value ?? '',
      rawCsrfToken: getHeaderString(request.headers['x-csrf-token']),
      requireCsrf: options.requireCsrfOnGuestWrite,
    });

    return {
      type: 'GUEST',
      guestId: session.guestId,
      sessionId: session.id,
    };
  }

  async resolveOptionalGuestSession(
    request: Request,
  ): Promise<GuestCartSessionRecord | null> {
    const guestCookie = extractSingleCookie(
      request.headers.cookie,
      CART_GUEST_SESSION_COOKIE_NAME,
    );

    if (!guestCookie.present) {
      return null;
    }

    const isBearerAuthenticated =
      typeof request.headers.authorization === 'string';

    return this.guestSessionAuthenticator.authenticate({
      rawSessionToken: guestCookie.value ?? '',
      rawCsrfToken: getHeaderString(request.headers['x-csrf-token']),
      // When authenticated via access_token cookie (not Bearer), enforce CSRF.
      requireCsrf: !isBearerAuthenticated,
    });
  }

  setGuestSessionCookies(
    response: Response,
    issuedSession: IssuedGuestCartSession,
  ): void {
    const isProduction = process.env.NODE_ENV === 'production';
    const maxAge = Math.max(
      0,
      issuedSession.expiresAt.getTime() - Date.now(),
    );

    response.cookie(
      CART_GUEST_SESSION_COOKIE_NAME,
      issuedSession.rawSessionToken,
      {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
        path: CART_COOKIE_PATH,
        expires: issuedSession.expiresAt,
        maxAge,
      },
    );

    response.cookie(
      CART_GUEST_CSRF_COOKIE_NAME,
      issuedSession.rawCsrfToken,
      {
        httpOnly: false,
        secure: isProduction,
        sameSite: 'lax',
        path: CART_COOKIE_PATH,
        expires: issuedSession.expiresAt,
        maxAge,
      },
    );

    response.setHeader('X-CSRF-Token', issuedSession.rawCsrfToken);
  }

  clearGuestSessionCookies(response: Response): void {
    const isProduction = process.env.NODE_ENV === 'production';

    response.clearCookie(CART_GUEST_SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: CART_COOKIE_PATH,
    });

    response.clearCookie(CART_GUEST_CSRF_COOKIE_NAME, {
      httpOnly: false,
      secure: isProduction,
      sameSite: 'lax',
      path: CART_COOKIE_PATH,
    });
  }
}
