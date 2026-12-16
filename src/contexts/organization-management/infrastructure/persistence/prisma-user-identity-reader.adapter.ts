import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  OrganizationUserIdentity,
  UserIdentityReaderPort,
} from '../../application/ports/user-identity-reader.port.js';

@Injectable()
export class PrismaUserIdentityReaderAdapter implements UserIdentityReaderPort {
  constructor(private readonly prisma: PrismaService) {}

  async findById(userId: string): Promise<OrganizationUserIdentity | null> {
    try {
      const user = await this.prisma.user.findUnique({
        where: {
          id: userId,
        },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          status: true,
          displayName: true,
        },
      });

      if (!user) {
        return null;
      }

      return {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerifiedAt !== null,
        status: user.status,
        displayName: user.displayName,
      };
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
