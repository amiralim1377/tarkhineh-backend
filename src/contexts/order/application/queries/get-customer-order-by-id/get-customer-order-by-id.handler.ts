import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { OrderAuthorizationDeniedError } from '../../errors/order-authorization-denied.error.js';
import { OrderNotFoundError } from '../../errors/order-not-found.error.js';
import { OrderReadModelMapper } from '../../mappers/order-read-model.mapper.js';
import {
  ORDER_REPOSITORY_PORT,
  type OrderRepository,
} from '../../ports/order.repository.port.js';
import type { OrderDetailReadModel } from '../../read-models/order.read-model.js';
import { GetCustomerOrderByIdQuery } from './get-customer-order-by-id.query.js';

@QueryHandler(GetCustomerOrderByIdQuery)
export class GetCustomerOrderByIdHandler
  implements IQueryHandler<GetCustomerOrderByIdQuery, OrderDetailReadModel>
{
  constructor(
    @Inject(ORDER_REPOSITORY_PORT)
    private readonly orderRepository: OrderRepository,
  ) {}

  async execute(
    query: GetCustomerOrderByIdQuery,
  ): Promise<OrderDetailReadModel> {
    const order = await this.orderRepository.findById(query.input.orderId);
    if (!order) {
      throw new OrderNotFoundError(query.input.orderId);
    }

    if (order.customerId !== query.input.customerId.trim()) {
      throw new OrderAuthorizationDeniedError(
        'Customer is not authorized to view this order.',
      );
    }

    return OrderReadModelMapper.toDetailReadModel(order);
  }
}
