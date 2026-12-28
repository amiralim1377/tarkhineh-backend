import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  FindOrganizationMembersPageInput,
  OrganizationMembershipReadPage,
  OrganizationMembershipReadPort,
} from '../../application/ports/organization-membership-read.port.js';
import type { OrganizationMembershipReadModel } from '../../application/read-models/organization-membership.read-model.js';

type OrganizationMembershipReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'organizationMembership'
>;

const organizationMembershipReadSelect = {
  id: true,
  organizationId: true,
  userId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      email: true,
      displayName: true,
    },
  },
} satisfies Prisma.OrganizationMembershipSelect;

@Injectable()
export class PrismaOrganizationMembershipReadRepository implements OrganizationMembershipReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: OrganizationMembershipReadPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    membershipId: string,
  ): Promise<OrganizationMembershipReadModel | null> {
    try {
      return await this.prisma.organizationMembership.findUnique({
        where: {
          id_organizationId: {
            id: membershipId,
            organizationId,
          },
        },
        select: organizationMembershipReadSelect,
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async findPage(
    input: FindOrganizationMembersPageInput,
  ): Promise<OrganizationMembershipReadPage> {
    const search = input.search?.trim();

    const where: Prisma.OrganizationMembershipWhereInput = {
      organizationId: input.organizationId,
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(search
        ? {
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
          }
        : {}),
    };

    try {
      const [items, totalItems] = await Promise.all([
        this.prisma.organizationMembership.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: organizationMembershipReadSelect,
        }),
        this.prisma.organizationMembership.count({ where }),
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
