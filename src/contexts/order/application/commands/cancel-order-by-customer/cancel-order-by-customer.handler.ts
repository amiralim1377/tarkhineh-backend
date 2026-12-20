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
import { OrderCancellationNotAllowedError } from '../../../domain/errors/order-cancellation-not-allowed.error.js';
import { ORDER_LIFECYCLE_ACTOR_TYPE } from '../../../domain/types/order-lifecycle-actor-type.type.js';
import { ORDER_STATUS } from '../../../domain/types/order-status.type.js';
import { OrderNotFoundError } from '../../errors/order-not-found.error.js';
import { OrderPromotionReservationConflictError } from '../../errors/order-promotion-reservation-conflict.error.js';
import {
  ORDER_CUSTOMER_PORT,
  type OrderCustomerPort,
} from '../../ports/order-customer.port.js';
import {
  ORDER_NOTIFICATION_PORT,
  type OrderNotificationPort,
} from '../../ports/order-notification.port.js';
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
import { persistOrderTransition } from '../order-lifecycle.helper.js';
import { CancelOrderByCustomerCommand } from './cancel-order-by-customer.command.js';

@CommandHandler(CancelOrderByCustomerCommand)
export class CancelOrderByCustomerHandler
  implements ICommandHandler<CancelOrderByCustomerCommand, OrderDetailReadModel>
{
  constructor(
    @Inject(ORDER_REPOSITORY_PORT)
    private readonly orderRepository: OrderRepository,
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

  async execute(
    command: CancelOrderByCustomerCommand,
  ): Promise<OrderDetailReadModel> {
    const { customerId, orderId, reason } = command.input;
    const normalizedCustomerId = customerId.trim();

    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new OrderNotFoundError(orderId);
    }

    const now = this.clock.now();
    const shouldReleasePromo = order.requiresPromotionReleaseOnCancel();

    // Validate ownership, status eligibility, and cancellation reason before releasing external reservations.
    const validatedCancellation = order.assertCanCancelByCustomer({
      customerId: normalizedCustomerId,
      reason,
      now,
    });
    const validatedReason = validatedCancellation.reason;

    if (shouldReleasePromo && order.promotionReservationKey !== null) {
      try {
        await this.promotionPort.releaseReservations({
          organizationId: order.organizationId,
          reservationKey: order.promotionReservationKey,
          customerId: order.customerId,
          reason: 'ORDER_CANCELLED_BY_CUSTOMER',
          now,
        });
      } catch (error) {
        if (
          error instanceof OrderPromotionReservationConflictPortError ||
          error instanceof OrderPromotionReservationNotFoundPortError
        ) {
          const latest = await this.orderRepository.findById(order.id);
          if (latest && latest.status !== ORDER_STATUS.PENDING) {
            throw new OrderCancellationNotAllowedError(
              latest.status,
              ORDER_LIFECYCLE_ACTOR_TYPE.CUSTOMER,
            );
          }

          throw new OrderPromotionReservationConflictError(error.message);
        }
        throw error;
      }
    }

    return persistOrderTransition({
      orderId: order.id,
      orderRepository: this.orderRepository,
      customerPort: this.customerPort,
      notificationPort: this.notificationPort,
      transactionRunner: this.transactionRunner,
      clock: this.clock,
      logger: this.logger,
      mutate: (latest, ts) =>
        latest.cancelByCustomer({
          customerId: normalizedCustomerId,
          reason: validatedReason,
          now: ts,
        }),
      notificationEvent: 'ORDER_CANCELLED',
      cancellationReason: validatedReason,
    });
  }
}
