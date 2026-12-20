import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  IdentityAccessUserLookup,
  IdentityAccessUserProfile,
  IdentityAccessUserStatus,
} from '../../contracts/user-lookup.contract.js';

@Injectable()
export class PrismaIdentityAccessUserLookup implements IdentityAccessUserLookup {
  constructor(private readonly prisma: PrismaService) {}

  async findStatusById(
    userId: string,
  ): Promise<IdentityAccessUserStatus | null> {
    try {
      const user = await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          status: true,
        },
      });

      return user?.status ?? null;
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async findProfileById(
    userId: string,
  ): Promise<IdentityAccessUserProfile | null> {
    try {
      const user = await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          status: true,
          displayName: true,
          phone: true,
          email: true,
          emailVerifiedAt: true,
        },
      });

      if (!user) {
        return null;
      }

      return {
        id: user.id,
        status: user.status,
        displayName: user.displayName,
        phone: user.phone,
        email: user.email,
        emailVerified: user.emailVerifiedAt !== null,
      };
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
