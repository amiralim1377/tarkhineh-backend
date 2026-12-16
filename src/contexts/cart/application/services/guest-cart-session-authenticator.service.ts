import { randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  SECURE_TOKEN_FACTORY,
  type SecureTokenFactory,
} from '../../../../shared/application/ports/secure-token-factory.port.js';
import { GuestCartSessionCsrfInvalidError } from '../errors/guest-cart-session-csrf-invalid.error.js';
import { GuestCartSessionInvalidError } from '../errors/guest-cart-session-invalid.error.js';
import {
  GUEST_CART_SESSION_POLICY,
  type GuestCartSessionPolicy,
} from '../ports/guest-cart-session-policy.port.js';
import {
  GUEST_CART_SESSION_REPOSITORY_PORT,
  type GuestCartSessionRecord,
  type GuestCartSessionRepository,
} from '../ports/guest-cart-session.repository.port.js';
import type { IssuedGuestCartSession } from '../types/issued-guest-cart-session.type.js';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface AuthenticateGuestSessionInput {
  readonly rawSessionToken: string;
  readonly rawCsrfToken?: string;
  readonly requireCsrf: boolean;
}

export interface IssuedGuestCartSessionData {
  readonly guestId: string;
  readonly sessionId: string;
  readonly recordInput: {
    readonly id: string;
    readonly guestId: string;
    readonly tokenHash: string;
    readonly csrfTokenHash: string;
    readonly expiresAt: Date;
    readonly createdAt: Date;
  };
  readonly issuedSession: IssuedGuestCartSession;
}

@Injectable()
export class GuestCartSessionAuthenticator {
  constructor(
    @Inject(GUEST_CART_SESSION_REPOSITORY_PORT)
    private readonly guestCartSessionRepository: GuestCartSessionRepository,
    @Inject(SECURE_TOKEN_FACTORY)
    private readonly secureTokenFactory: SecureTokenFactory,
    @Inject(GUEST_CART_SESSION_POLICY)
    private readonly policy: GuestCartSessionPolicy,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  async authenticate(
    input: AuthenticateGuestSessionInput,
  ): Promise<GuestCartSessionRecord> {
    if (!TOKEN_PATTERN.test(input.rawSessionToken)) {
      throw new GuestCartSessionInvalidError();
    }

    const tokenHash = this.secureTokenFactory.hash(input.rawSessionToken);
    const session =
      await this.guestCartSessionRepository.findByTokenHash(tokenHash);

    if (!session) {
      throw new GuestCartSessionInvalidError();
    }

    const now = this.clock.now();

    if (
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= now.getTime()
    ) {
      throw new GuestCartSessionInvalidError();
    }

    if (input.requireCsrf) {
      if (
        typeof input.rawCsrfToken !== 'string' ||
        !TOKEN_PATTERN.test(input.rawCsrfToken)
      ) {
        throw new GuestCartSessionCsrfInvalidError();
      }

      const providedCsrfHash = this.secureTokenFactory.hash(input.rawCsrfToken);
      const expectedBuffer = Buffer.from(session.csrfTokenHash, 'hex');
      const providedBuffer = Buffer.from(providedCsrfHash, 'hex');

      if (
        expectedBuffer.length === 0 ||
        expectedBuffer.length !== providedBuffer.length ||
        !timingSafeEqual(expectedBuffer, providedBuffer)
      ) {
        throw new GuestCartSessionCsrfInvalidError();
      }
    }

    return session;
  }

  prepareNewSession(): IssuedGuestCartSessionData {
    const sessionId = randomUUID();
    const guestId = randomUUID();
    const sessionToken = this.secureTokenFactory.create({ byteLength: 32 });
    const csrfToken = this.secureTokenFactory.create({ byteLength: 32 });
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + this.policy.ttlSeconds * 1000);

    return {
      guestId,
      sessionId,
      recordInput: {
        id: sessionId,
        guestId,
        tokenHash: sessionToken.tokenHash,
        csrfTokenHash: csrfToken.tokenHash,
        expiresAt,
        createdAt: now,
      },
      issuedSession: {
        guestId,
        rawSessionToken: sessionToken.rawToken,
        rawCsrfToken: csrfToken.rawToken,
        expiresAt,
      },
    };
  }
}
