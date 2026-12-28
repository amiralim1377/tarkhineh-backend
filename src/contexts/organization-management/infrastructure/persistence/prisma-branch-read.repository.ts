import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import type {
  BranchReadPage,
  BranchReadPort,
  FindBranchesPageInput,
} from '../../application/ports/branch-read.port.js';
import type { BranchReadModel } from '../../application/read-models/branch.read-model.js';

type BranchReadPrismaClient = Pick<Prisma.TransactionClient, 'branch'>;

const branchReadSelect = {
  id: true,
  organizationId: true,
  nameFa: true,
  nameEn: true,
  slug: true,
  status: true,
  phoneNumber: true,
  addressFa: true,
  addressEn: true,
  cityFa: true,
  cityEn: true,
  postalCode: true,
  countryCode: true,
  latitude: true,
  longitude: true,
  timeZoneId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BranchSelect;

@Injectable()
export class PrismaBranchReadRepository implements BranchReadPort {
  constructor(
    @Inject(PrismaService)
    private readonly prisma: BranchReadPrismaClient,
  ) {}

  async findById(
    organizationId: string,
    branchId: string,
  ): Promise<BranchReadModel | null> {
    try {
      return await this.prisma.branch.findUnique({
        where: {
          id_organizationId: {
            id: branchId,
            organizationId,
          },
        },
        select: branchReadSelect,
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async findPage(input: FindBranchesPageInput): Promise<BranchReadPage> {
    const search = input.search?.trim();

    const where: Prisma.BranchWhereInput = {
      organizationId: input.organizationId,
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(search
        ? {
            OR: [
              {
                nameFa: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                nameEn: {
                  contains: search,
                  mode: 'insensitive',
                },
              },
              {
                cityFa: {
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
        this.prisma.branch.findMany({
          where,
          skip: input.offset,
          take: input.limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: branchReadSelect,
        }),
        this.prisma.branch.count({ where }),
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
