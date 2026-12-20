import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import type { PaginatedResult } from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationProvider } from '../../../../../shared/application/pagination/pagination.provider.js';
import {
  ORDER_READ_REPOSITORY_PORT,
  type OrderReadRepository,
} from '../../ports/order-read.repository.port.js';
import type { OrderSummaryReadModel } from '../../read-models/order.read-model.js';
import { ListCustomerOrdersQuery } from './list-customer-orders.query.js';

@QueryHandler(ListCustomerOrdersQuery)
export class ListCustomerOrdersHandler
  implements
    IQueryHandler<
      ListCustomerOrdersQuery,
      PaginatedResult<OrderSummaryReadModel>
    >
{
  constructor(
    @Inject(ORDER_READ_REPOSITORY_PORT)
    private readonly orderReadRepository: OrderReadRepository,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: ListCustomerOrdersQuery,
  ): Promise<PaginatedResult<OrderSummaryReadModel>> {
    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });

    const page = await this.orderReadRepository.findCustomerOrdersPage({
      customerId: query.input.customerId.trim(),
      branchId: query.input.branchId?.trim() || undefined,
      status: query.input.status,
      fulfillmentType: query.input.fulfillmentType,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    return this.paginationProvider.createPaginatedResult({
      items: page.items,
      totalItems: page.totalItems,
      pagination,
    });
  }
}
