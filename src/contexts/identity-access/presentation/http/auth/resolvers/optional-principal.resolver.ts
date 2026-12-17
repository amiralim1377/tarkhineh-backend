import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthType } from '../contracts/auth-type.enum.js';
import {
  AUTHENTICATION_STRATEGIES,
  type AuthenticatedPrincipal,
  type AuthenticationStrategy,
} from '../contracts/authentication-strategy.js';
import { ACCESS_TOKEN_COOKIE_NAME } from '../strategies/cookie-jwt.strategy.js';

function hasAccessTokenCookie(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) {
    return false;
  }

  for (const part of cookieHeader.split(';')) {
    const separatorIndex = part.indexOf('=');
    if (separatorIndex < 0) {
      continue;
    }
    if (part.slice(0, separatorIndex).trim() === ACCESS_TOKEN_COOKIE_NAME) {
      return true;
    }
  }

  return false;
}

@Injectable()
export class OptionalPrincipalResolver {
  private readonly strategiesByType: ReadonlyMap<
    AuthType,
    AuthenticationStrategy
  >;

  constructor(
    @Inject(AUTHENTICATION_STRATEGIES)
    strategies: readonly AuthenticationStrategy[],
  ) {
    this.strategiesByType = new Map(
      strategies.map((strategy) => [strategy.authType, strategy]),
    );
  }

  async resolveOptionalPrincipal(
    request: Request,
  ): Promise<AuthenticatedPrincipal | null> {
    if (typeof request.headers.authorization === 'string') {
      const bearerStrategy = this.strategiesByType.get(AuthType.Bearer);
      const principal = bearerStrategy
        ? await bearerStrategy.authenticate(request)
        : null;
      if (!principal) {
        throw new UnauthorizedException();
      }
      return principal;
    }

    if (hasAccessTokenCookie(request.headers.cookie)) {
      const cookieStrategy = this.strategiesByType.get(AuthType.Cookie);
      const principal = cookieStrategy
        ? await cookieStrategy.authenticate(request)
        : null;
      if (!principal) {
        throw new UnauthorizedException();
      }
      return principal;
    }

    return null;
  }
}
