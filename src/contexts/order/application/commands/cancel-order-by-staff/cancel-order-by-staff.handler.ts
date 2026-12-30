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
import { ORDER_CANCELLATION_CATEGORY } from '../../../domain/types/order-cancellation-category.type.js';
import { ORDER_LIFECYCLE_ACTOR_TYPE } from '../../../domain/types/order-lifecycle-actor-type.type.js';
import { ORDER_PROMOTION_RESERVATION_STATUS } from '../../../domain/types/order-promotion-reservation-status.type.js';
import { ORDER_STATUS } from '../../../domain/types/order-status.type.js';
import { OrderPromotionReservationConflictError } from '../../errors/order-promotion-reservation-conflict.error.js';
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
  loadScopedBranchOrderForStaff,
  persistOrderTransition,
} from '../order-lifecycle.helper.js';
import {
  PAYMENT_BRANCH_REJECTION_CONTRACT,
  type PaymentBranchRejectionContract,
} from '../../../../payment/contracts/payment-branch-rejection.contract.js';
import { CancelOrderByStaffCommand } from './cancel-order-by-staff.command.js';

@CommandHandler(CancelOrderByStaffCommand)
export class CancelOrderByStaffHandler implements ICommandHandler<
  CancelOrderByStaffCommand,
  OrderDetailReadModel
> {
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
    @Inject(PAYMENT_BRANCH_REJECTION_CONTRACT)
    private readonly branchRejectionRefundContract: PaymentBranchRejectionContract,
  ) {}

  async execute(
    command: CancelOrderByStaffCommand,
  ): Promise<OrderDetailReadModel> {
    const { actorUserId, organizationId, branchId, orderId, reason, category } =
      command.input;

    const order = await loadScopedBranchOrderForStaff({
      actorUserId,
      organizationId,
      branchId,
      orderId,
      authorizationPort: this.authorizationPort,
      organizationBranchPort: this.organizationBranchPort,
      orderRepository: this.orderRepository,
    });

    const now = this.clock.now();
    const shouldReleasePromo = order.requiresPromotionReleaseOnCancel();

    // Validate status eligibility, category, and reason before releasing external reservations.
    const validatedCancellation = order.assertCanCancelByStaff({
      staffUserId: actorUserId,
      reason,
      category,
      now,
    });
    const validatedReason = validatedCancellation.reason;
    const rawCategory =
      validatedCancellation.cancellationCategory ??
      ORDER_CANCELLATION_CATEGORY.OPERATIONAL_FAILURE;
    const resolvedCategory =
      rawCategory === ORDER_CANCELLATION_CATEGORY.SYSTEM_EXPIRED
        ? ORDER_CANCELLATION_CATEGORY.OPERATIONAL_FAILURE
        : rawCategory;

    if (shouldReleasePromo && order.promotionReservationKey !== null) {
      try {
        await this.promotionPort.releaseReservations({
          organizationId: order.organizationId,
          reservationKey: order.promotionReservationKey,
          customerId: order.customerId,
          reason: 'ORDER_CANCELLED_BY_STAFF',
          now,
        });
      } catch (error) {
        if (
          error instanceof OrderPromotionReservationConflictPortError ||
          error instanceof OrderPromotionReservationNotFoundPortError
        ) {
          const latest = await this.orderRepository.findById(order.id);
          if (latest && latest.status !== ORDER_STATUS.PENDING) {
            if (
              latest.promotionReservationStatus ===
                ORDER_PROMOTION_RESERVATION_STATUS.REDEEMED &&
              latest.status !== ORDER_STATUS.COMPLETED &&
              latest.status !== ORDER_STATUS.CANCELLED
            ) {
              // Concurrent confirmation already redeemed the promotions before cancellation;
              // proceed to cancel the confirmed order while preserving the REDEEMED ledger.
            } else {
              throw new OrderCancellationNotAllowedError(
                latest.status,
                ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
              );
            }
          } else {
            throw new OrderPromotionReservationConflictError(error.message);
          }
        } else {
          throw error;
        }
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
        latest.cancelByStaff({
          staffUserId: actorUserId,
          reason: validatedReason,
          category: resolvedCategory,
          now: ts,
        }),
      notificationEvent: 'ORDER_CANCELLED',
      cancellationReason: validatedReason,
      afterUpdateInTransaction: async (latest, tx, ts) => {
        await this.branchRejectionRefundContract.onOrderCancelled(
          {
            organizationId: latest.organizationId,
            branchId: latest.branchId,
            orderId: latest.id,
            isPaid: latest.isPaid(),
            cancelledByActorType: ORDER_LIFECYCLE_ACTOR_TYPE.STAFF,
            cancelledByUserId: actorUserId,
            cancellationCategory: resolvedCategory,
            reason: validatedReason,
            occurredAt: ts,
          },
          tx,
        );
      },
    });
  }
}
