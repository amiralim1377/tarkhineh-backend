import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';

import {
  CLOCK,
  type Clock,
} from '../../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../../shared/application/ports/logger.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../../shared/application/ports/transaction-runner.port.js';
import {
  ORDER_AUTHORIZATION_PORT,
  type OrderAuthorizationPort,
} from '../../ports/order-authorization.port.js';
import {
  ORDER_CUSTOMER_PORT,
  type OrderCustomerPort,
} from '../../ports/order-customer.port.js';
import {
  ORDER_NOTIFICATION_PORT,
  type OrderNotificationPort,
} from '../../ports/order-notification.port.js';
import {
  ORDER_ORGANIZATION_BRANCH_PORT,
  type OrderOrganizationBranchPort,
} from '../../ports/order-organization-branch.port.js';
import {
  ORDER_REPOSITORY_PORT,
  type OrderRepository,
} from '../../ports/order.repository.port.js';
import type { OrderDetailReadModel } from '../../read-models/order.read-model.js';
import {
  loadScopedBranchOrderForStaff,
  persistOrderTransition,
} from '../order-lifecycle.helper.js';
import { StartPreparingOrderCommand } from './start-preparing-order.command.js';

@CommandHandler(StartPreparingOrderCommand)
export class StartPreparingOrderHandler
  implements ICommandHandler<StartPreparingOrderCommand, OrderDetailReadModel>
{
  constructor(
    @Inject(ORDER_REPOSITORY_PORT)
    private readonly orderRepository: OrderRepository,
    @Inject(ORDER_AUTHORIZATION_PORT)
    private readonly authorizationPort: OrderAuthorizationPort,
    @Inject(ORDER_ORGANIZATION_BRANCH_PORT)
    private readonly organizationBranchPort: OrderOrganizationBranchPort,
    @Inject(ORDER_CUSTOMER_PORT)
    private readonly customerPort: OrderCustomerPort,
    @Inject(ORDER_NOTIFICATION_PORT)
    private readonly notificationPort: OrderNotificationPort,
    @Inject(TRANSACTION_RUNNER)
    private readonly transactionRunner: TransactionRunner,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  async execute(
    command: StartPreparingOrderCommand,
  ): Promise<OrderDetailReadModel> {
    const { actorUserId, organizationId, branchId, orderId } = command.input;

    await loadScopedBranchOrderForStaff({
      actorUserId,
      organizationId,
      branchId,
      orderId,
      authorizationPort: this.authorizationPort,
      organizationBranchPort: this.organizationBranchPort,
      orderRepository: this.orderRepository,
    });

    return persistOrderTransition({
      orderId,
      organizationId,
      branchId,
      orderRepository: this.orderRepository,
      customerPort: this.customerPort,
      notificationPort: this.notificationPort,
      transactionRunner: this.transactionRunner,
      clock: this.clock,
      logger: this.logger,
      mutate: (latest, ts) =>
        latest.startPreparing({ startedByUserId: actorUserId, now: ts }),
    });
  }
}
