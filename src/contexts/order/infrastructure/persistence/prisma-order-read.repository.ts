import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../../../generated/prisma/client.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import type {
  FindBranchOrdersPageInput,
  FindCustomerOrdersPageInput,
  FindOrganizationOrdersPageInput,
  OrderReadPage,
  OrderReadRepository,
} from '../../application/ports/order-read.repository.port.js';
import {
  ORDER_SUMMARY_SELECT,
  PrismaOrderMapper,
} from './mappers/prisma-order.mapper.js';

@Injectable()
export class PrismaOrderReadRepository implements OrderReadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCustomerOrdersPage(
    input: FindCustomerOrdersPageInput,
  ): Promise<OrderReadPage> {
    return this.findPage(
      {
        customerId: input.customerId,
        ...(input.branchId ? { branchId: input.branchId } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.fulfillmentType
          ? { fulfillmentType: input.fulfillmentType }
          : {}),
      },
      input.offset,
      input.limit,
    );
  }

  async findOrganizationOrdersPage(
    input: FindOrganizationOrdersPageInput,
  ): Promise<OrderReadPage> {
    return this.findPage(
      {
        organizationId: input.organizationId,
        ...(input.branchId ? { branchId: input.branchId } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.fulfillmentType
          ? { fulfillmentType: input.fulfillmentType }
          : {}),
      },
      input.offset,
      input.limit,
    );
  }

  async findBranchOrdersPage(
    input: FindBranchOrdersPageInput,
  ): Promise<OrderReadPage> {
    return this.findPage(
      {
        organizationId: input.organizationId,
        branchId: input.branchId,
        ...(input.status ? { status: input.status } : {}),
        ...(input.fulfillmentType
          ? { fulfillmentType: input.fulfillmentType }
          : {}),
      },
      input.offset,
      input.limit,
    );
  }

  private async findPage(
    where: Prisma.OrderWhereInput,
    offset: number,
    limit: number,
  ): Promise<OrderReadPage> {
    try {
      const [rows, totalItems] = await Promise.all([
        this.prisma.order.findMany({
          where,
          select: ORDER_SUMMARY_SELECT,
          orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
          skip: offset,
          take: limit,
        }),
        this.prisma.order.count({ where }),
      ]);

      return {
        items: rows.map((row) => PrismaOrderMapper.toSummaryReadModel(row)),
        totalItems,
      };
    } catch (error) {
      throw normalizePrismaError(error);
    }
  }
}
