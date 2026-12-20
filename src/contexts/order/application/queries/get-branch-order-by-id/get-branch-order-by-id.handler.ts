import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { OrderAuthorizationDeniedError } from '../../errors/order-authorization-denied.error.js';
import { OrderBranchNotFoundError } from '../../errors/order-branch-not-found.error.js';
import { OrderNotFoundError } from '../../errors/order-not-found.error.js';
import { OrderReadModelMapper } from '../../mappers/order-read-model.mapper.js';
import {
  ORDER_AUTHORIZATION_PORT,
  type OrderAuthorizationPort,
} from '../../ports/order-authorization.port.js';
import {
  ORDER_ORGANIZATION_BRANCH_PORT,
  type OrderOrganizationBranchPort,
} from '../../ports/order-organization-branch.port.js';
import {
  ORDER_REPOSITORY_PORT,
  type OrderRepository,
} from '../../ports/order.repository.port.js';
import type { OrderDetailReadModel } from '../../read-models/order.read-model.js';
import { GetBranchOrderByIdQuery } from './get-branch-order-by-id.query.js';

@QueryHandler(GetBranchOrderByIdQuery)
export class GetBranchOrderByIdHandler
  implements IQueryHandler<GetBranchOrderByIdQuery, OrderDetailReadModel>
{
  constructor(
    @Inject(ORDER_REPOSITORY_PORT)
    private readonly orderRepository: OrderRepository,
    @Inject(ORDER_AUTHORIZATION_PORT)
    private readonly authorizationPort: OrderAuthorizationPort,
    @Inject(ORDER_ORGANIZATION_BRANCH_PORT)
    private readonly organizationBranchPort: OrderOrganizationBranchPort,
  ) {}

  async execute(query: GetBranchOrderByIdQuery): Promise<OrderDetailReadModel> {
    const { actorUserId, organizationId, branchId, orderId } = query.input;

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

    const order = await this.orderRepository.findById(orderId);
    if (
      !order ||
      order.organizationId !== organizationId ||
      order.branchId !== branchId
    ) {
      throw new OrderNotFoundError(orderId);
    }

    return OrderReadModelMapper.toDetailReadModel(order);
  }
}
