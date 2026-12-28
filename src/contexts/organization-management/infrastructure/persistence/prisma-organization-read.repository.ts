import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  FindUserOrganizationsPageInput,
  OrganizationReadPage,
  OrganizationReadPort,
} from '../../application/ports/organization-read.port.js';
import type { OrganizationReadModel } from '../../application/read-models/organization.read-model.js';

type OrganizationReadPrismaClient = Pick<
  Prisma.TransactionClient,
  'organization'
>;

const organizationReadSelect = {
  id: true,
  name: true,
  slug: true,
  ownerUserId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.OrganizationSelect;

@Injectable()
export class PrismaOrganizationReadRepository implements OrganizationReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: OrganizationReadPrismaClient,
  ) {}

  async findById(
    organizationId: string,
  ): Promise<OrganizationReadModel | null> {
    try {
      return await this.prisma.organization.findUnique({
        where: {
          id: organizationId,
        },
        select: organizationReadSelect,
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async findPageForUser(
    input: FindUserOrganizationsPageInput,
  ): Promise<OrganizationReadPage> {
    const search = input.search?.trim();

    const where: Prisma.OrganizationWhereInput = {
      memberships: {
        some: {
          userId: input.userId,
          status: 'ACTIVE',
        },
      },
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(search
        ? {
            OR: [
              {
                name: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                slug: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    try {
      const [items, totalItems] = await Promise.all([
        this.prisma.organization.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: organizationReadSelect,
        }),
        this.prisma.organization.count({ where }),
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
