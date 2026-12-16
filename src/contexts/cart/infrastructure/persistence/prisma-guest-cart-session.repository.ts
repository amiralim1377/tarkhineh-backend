import { Inject, Injectable } from '@nestjs/common';
import {
  GuestCartSessionRevocationReason as PrismaRevocationReason,
  Prisma,
} from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  CreateGuestCartSessionInput,
  GuestCartSessionRecord,
  GuestCartSessionRepository,
} from '../../application/ports/guest-cart-session.repository.port.js';
import { GuestCartSessionRevocationReason } from '../../application/types/guest-cart-session-revocation-reason.type.js';

type GuestCartSessionPrismaClient = Pick<
  Prisma.TransactionClient,
  'guestCartSession'
>;

function isSerializationConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2034'
  );
}

@Injectable()
export class PrismaGuestCartSessionRepository implements GuestCartSessionRepository {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: GuestCartSessionPrismaClient,
  ) {}

  async findByTokenHash(
    tokenHash: string,
  ): Promise<GuestCartSessionRecord | null> {
    let record;

    try {
      record = await this.prisma.guestCartSession.findUnique({
        where: { tokenHash },
      });
    } catch (error) {
      if (isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }

    return record ?? null;
  }

  async create(
    input: CreateGuestCartSessionInput,
  ): Promise<GuestCartSessionRecord> {
    try {
      return await this.prisma.guestCartSession.create({
        data: {
          id: input.id,
          guestId: input.guestId,
          tokenHash: input.tokenHash,
          csrfTokenHash: input.csrfTokenHash,
          expiresAt: input.expiresAt,
          createdAt: input.createdAt,
          updatedAt: input.createdAt,
        },
      });
    } catch (error) {
      if (isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async touchLastUsed(sessionId: string, usedAt: Date): Promise<void> {
    try {
      await this.prisma.guestCartSession.updateMany({
        where: {
          id: sessionId,
          revokedAt: null,
        },
        data: {
          lastUsedAt: usedAt,
          updatedAt: usedAt,
        },
      });
    } catch (error) {
      if (isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async revoke(
    sessionId: string,
    reason: GuestCartSessionRevocationReason,
    revokedAt: Date,
  ): Promise<void> {
    try {
      await this.prisma.guestCartSession.updateMany({
        where: {
          id: sessionId,
          revokedAt: null,
        },
        data: {
          revokedAt,
          revocationReason: reason as PrismaRevocationReason,
          updatedAt: revokedAt,
        },
      });
    } catch (error) {
      if (isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }

  async revokeByGuestId(
    guestId: string,
    reason: GuestCartSessionRevocationReason,
    revokedAt: Date,
  ): Promise<void> {
    try {
      await this.prisma.guestCartSession.updateMany({
        where: {
          guestId,
          revokedAt: null,
        },
        data: {
          revokedAt,
          revocationReason: reason as PrismaRevocationReason,
          updatedAt: revokedAt,
        },
      });
    } catch (error) {
      if (isSerializationConflict(error)) {
        throw error;
      }

      throw normalizePrismaError(error);
    }
  }
}
