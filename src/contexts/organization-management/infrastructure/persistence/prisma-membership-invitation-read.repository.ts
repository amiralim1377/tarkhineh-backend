import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  FindMembershipInvitationsPageInput,
  MembershipInvitationReadPage,
  MembershipInvitationReadPort,
} from '../../application/ports/membership-invitation-read.port.js';

type MembershipInvitationReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'membershipInvitation'
>;

const membershipInvitationReadSelect = {
  id: true,
  organizationId: true,
  branchId: true,
  email: true,
  inviterUserId: true,
  scope: true,
  status: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MembershipInvitationSelect;

@Injectable()
export class PrismaMembershipInvitationReadRepository
  implements MembershipInvitationReadPort
{
  constructor(
    @Inject(PrismaService)
    private readonly prisma: MembershipInvitationReadPrismaClient,
  ) {}

  async findPage(
    input: FindMembershipInvitationsPageInput,
  ): Promise<MembershipInvitationReadPage> {
    const where: Prisma.MembershipInvitationWhereInput = {
      organizationId: input.organizationId,
      ...(input.branchId === undefined ? {} : { branchId: input.branchId }),
      ...(input.scope === undefined ? {} : { scope: input.scope }),
      ...(input.status === undefined ? {} : { status: input.status }),
    };

    try {
      const [items, totalItems] = await Promise.all([
        this.prisma.membershipInvitation.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: membershipInvitationReadSelect,
        }),
        this.prisma.membershipInvitation.count({ where }),
      ]);

      return {
        items,
        totalItems,
      };
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
