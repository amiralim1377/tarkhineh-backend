import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import { OrderAuthorizationDeniedError } from '../../errors/order-authorization-denied.error.js';
import { OrderBranchNotFoundError } from '../../errors/order-branch-not-found.error.js';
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
import { ListBranchOrdersQuery } from './list-branch-orders.query.js';

@QueryHandler(ListBranchOrdersQuery)
export class ListBranchOrdersHandler
  implements
    IQueryHandler<ListBranchOrdersQuery, PaginatedResult<OrderSummaryReadModel>>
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
    query: ListBranchOrdersQuery,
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

    const allowed = await this.authorizationPort.canReadBranchOrders({
      actorUserId,
      organizationId,
      branchId,
    });
    if (!allowed) {
      throw new OrderAuthorizationDeniedError(
        'Actor is not authorized to read orders for this branch.',
      );
    }

    const branch = await this.organizationBranchPort.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new OrderBranchNotFoundError(branchId);
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page,
      pageSize,
    });

    const result = await this.orderReadRepository.findBranchOrdersPage({
      organizationId,
      branchId,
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
