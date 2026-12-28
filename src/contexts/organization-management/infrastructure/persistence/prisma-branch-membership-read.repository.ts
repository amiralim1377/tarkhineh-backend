import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  BranchMembershipReadPage,
  BranchMembershipReadPort,
  FindBranchMembersPageInput,
} from '../../application/ports/branch-membership-read.port.js';
import type { BranchMembershipReadModel } from '../../application/read-models/branch-membership.read-model.js';

type BranchMembershipReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'branchMembership'
>;

const branchMembershipReadSelect = {
  id: true,
  organizationId: true,
  branchId: true,
  organizationMembershipId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  organizationMembership: {
    select: {
      userId: true,
      status: true,
      user: {
        select: {
          email: true,
          displayName: true,
        },
      },
    },
  },
} satisfies Prisma.BranchMembershipSelect;

type PersistedBranchMembershipReadRecord = Prisma.BranchMembershipGetPayload<{
  select: typeof branchMembershipReadSelect;
}>;

function toReadModel(
  record: PersistedBranchMembershipReadRecord,
): BranchMembershipReadModel {
  return {
    id: record.id,
    organizationId: record.organizationId,
    branchId: record.branchId,
    organizationMembershipId: record.organizationMembershipId,
    userId: record.organizationMembership.userId,
    status: record.status,
    organizationMembershipStatus: record.organizationMembership.status,
    user: {
      email: record.organizationMembership.user.email,
      displayName: record.organizationMembership.user.displayName,
    },
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

@Injectable()
export class PrismaBranchMembershipReadRepository implements BranchMembershipReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchMembershipReadPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    branchId: string,
    membershipId: string,
  ): Promise<BranchMembershipReadModel | null> {
    try {
      const record = await this.prisma.branchMembership.findFirst({
        where: {
          id: membershipId,
          organizationId,
          branchId,
        },
        select: branchMembershipReadSelect,
      });

      return record ? toReadModel(record) : null;
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async findPage(
    input: FindBranchMembersPageInput,
  ): Promise<BranchMembershipReadPage> {
    const search = input.search?.trim();

    const where: Prisma.BranchMembershipWhereInput = {
      organizationId: input.organizationId,
      branchId: input.branchId,
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(search
        ? {
            organizationMembership: {
              is: {
                user: {
                  is: {
                    OR: [
                      {
                        email: {
                          contains: search,
                          mode: 'insensitive',
                        },
                      },
                      {
                        displayName: {
                          contains: search,
                          mode: 'insensitive',
                        },
                      },
                    ],
                  },
                },
              },
            },
          }
        : {}),
    };

    try {
      const [records, totalItems] = await Promise.all([
        this.prisma.branchMembership.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: branchMembershipReadSelect,
        }),
        this.prisma.branchMembership.count({ where }),
      ]);

      return {
        items: records.map(toReadModel),
        totalItems,
      };
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
