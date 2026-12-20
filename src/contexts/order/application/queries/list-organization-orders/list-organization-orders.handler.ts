import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { OrderAuthorizationDeniedError } from '../../errors/order-authorization-denied.error.js';
import { OrderBranchNotFoundError } from '../../errors/order-branch-not-found.error.js';
import { OrderOrganizationNotFoundError } from '../../errors/order-organization-not-found.error.js';
import {
  ORDER_AUTHORIZATION_PORT,
  type OrderAuthorizationPort,
} from '../../ports/order-authorization.port.js';
import {
  ORDER_ORGANIZATION_BRANCH_PORT,
  type OrderOrganizationBranchPort,
} from '../../ports/order-organization-branch.port.js';
import {
  ORDER_READ_REPOSITORY_PORT,
  type OrderReadRepository,
} from '../../ports/order-read.repository.port.js';
import type { OrderSummaryReadModel } from '../../read-models/order.read-model.js';
import { ListOrganizationOrdersQuery } from './list-organization-orders.query.js';

@QueryHandler(ListOrganizationOrdersQuery)
export class ListOrganizationOrdersHandler
  implements
    IQueryHandler<
      ListOrganizationOrdersQuery,
      PaginatedResult<OrderSummaryReadModel>
    >
{
  constructor(
    @Inject(ORDER_READ_REPOSITORY_PORT)
    private readonly orderReadRepository: OrderReadRepository,
    @Inject(ORDER_AUTHORIZATION_PORT)
    private readonly authorizationPort: OrderAuthorizationPort,
    @Inject(ORDER_ORGANIZATION_BRANCH_PORT)
    private readonly organizationBranchPort: OrderOrganizationBranchPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: ListOrganizationOrdersQuery,
  ): Promise<PaginatedResult<OrderSummaryReadModel>> {
    const {
      actorUserId,
      organizationId,
      branchId,
      status,
      fulfillmentType,
      page,
      pageSize,
    } = query.input;

    const allowed = await this.authorizationPort.canReadOrganizationOrders({
      actorUserId,
      organizationId,
    });
    if (!allowed) {
      throw new OrderAuthorizationDeniedError(
        'Actor is not authorized to read orders for this organization.',
      );
    }

    const organization =
      await this.organizationBranchPort.findOrganizationById(organizationId);
    if (!organization) {
      throw new OrderOrganizationNotFoundError(organizationId);
    }

    const normalizedBranchId = branchId?.trim() || undefined;
    if (normalizedBranchId) {
      const branch =
        await this.organizationBranchPort.findBranchById(normalizedBranchId);
      if (!branch || branch.organizationId !== organizationId) {
        throw new OrderBranchNotFoundError(normalizedBranchId);
      }
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const result = await this.orderReadRepository.findOrganizationOrdersPage({
      organizationId,
      branchId: normalizedBranchId,
      status,
      fulfillmentType,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    return this.paginationProvider.createPaginatedResult({
      items: result.items,
      totalItems: result.totalItems,
      pagination,
    });
  }
}
