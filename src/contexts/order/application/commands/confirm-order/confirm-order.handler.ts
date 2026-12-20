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
import { OrderStatusTransitionNotAllowedError } from '../../../domain/errors/order-status-transition-not-allowed.error.js';
import { ORDER_STATUS } from '../../../domain/types/order-status.type.js';
import { OrderPromotionReservationExpiredError } from '../../errors/order-promotion-reservation-expired.error.js';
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
  ORDER_PROMOTION_PORT,
  OrderPromotionReservationConflictPortError,
  OrderPromotionReservationNotFoundPortError,
  type OrderPromotionPort,
} from '../../ports/order-promotion.port.js';
import {
  ORDER_REPOSITORY_PORT,
  type OrderRepository,
} from '../../ports/order.repository.port.js';
import type { OrderDetailReadModel } from '../../read-models/order.read-model.js';
import {
  buildPromotionDiscountMaps,
  loadScopedBranchOrderForStaff,
  persistOrderTransition,
} from '../order-lifecycle.helper.js';
import { ConfirmOrderCommand } from './confirm-order.command.js';

@CommandHandler(ConfirmOrderCommand)
export class ConfirmOrderHandler
  implements ICommandHandler<ConfirmOrderCommand, OrderDetailReadModel>
{
  constructor(
    @Inject(ORDER_REPOSITORY_PORT)
    private readonly orderRepository: OrderRepository,
    @Inject(ORDER_AUTHORIZATION_PORT)
    private readonly authorizationPort: OrderAuthorizationPort,
    @Inject(ORDER_ORGANIZATION_BRANCH_PORT)
    private readonly organizationBranchPort: OrderOrganizationBranchPort,
    @Inject(ORDER_PROMOTION_PORT)
    private readonly promotionPort: OrderPromotionPort,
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

  async execute(command: ConfirmOrderCommand): Promise<OrderDetailReadModel> {
    const { actorUserId, organizationId, branchId, orderId } = command.input;

    const order = await loadScopedBranchOrderForStaff({
      actorUserId,
      organizationId,
      branchId,
      orderId,
      authorizationPort: this.authorizationPort,
      organizationBranchPort: this.organizationBranchPort,
      orderRepository: this.orderRepository,
    });

    if (order.status !== ORDER_STATUS.PENDING) {
      throw new OrderStatusTransitionNotAllowedError(
        order.status,
        ORDER_STATUS.CONFIRMED,
      );
    }

    const now = this.clock.now();
    if (order.requiresPromotionConfirmation()) {
      const { discountAmountsByPromotionId, discountAmountsByCouponId } =
        buildPromotionDiscountMaps(order);

      try {
        await this.promotionPort.confirmRedemptions({
          organizationId: order.organizationId,
          reservationKey: order.promotionReservationKey!,
          customerId: order.customerId,
          referenceId: order.id,
          discountAmountsByPromotionId,
          discountAmountsByCouponId,
          now,
        });
      } catch (error) {
        if (
          error instanceof OrderPromotionReservationConflictPortError ||
          error instanceof OrderPromotionReservationNotFoundPortError
        ) {
          const latest = await this.orderRepository.findById(order.id);
          if (latest && latest.status !== ORDER_STATUS.PENDING) {
            throw new OrderStatusTransitionNotAllowedError(
              latest.status,
              ORDER_STATUS.CONFIRMED,
            );
          }

          throw new OrderPromotionReservationExpiredError(
            order.id,
            order.promotionReservationKey!,
          );
        }
        throw error;
      }
    }

    return persistOrderTransition({
      orderId: order.id,
      organizationId,
      branchId,
      orderRepository: this.orderRepository,
      customerPort: this.customerPort,
      notificationPort: this.notificationPort,
      transactionRunner: this.transactionRunner,
      clock: this.clock,
      logger: this.logger,
      mutate: (latest, ts) =>
        latest.confirm({ confirmedByUserId: actorUserId, now: ts }),
      notificationEvent: 'ORDER_CONFIRMED',
    });
  }
}
