import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import type { OrderFulfillmentType } from '../../domain/types/order-fulfillment-type.type.js';

export const ORDER_NOTIFICATION_PORT = Symbol('ORDER_NOTIFICATION_PORT');

export type OrderNotificationEventType =
  | 'ORDER_PLACED'
  | 'ORDER_CONFIRMED'
  | 'ORDER_READY'
  | 'ORDER_CANCELLED';

export interface OrderStatusNotificationInput {
  readonly eventType: OrderNotificationEventType;
  readonly orderId: string;
  readonly orderNumber: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchNameFa: string;
  readonly customerId: string;
  readonly recipientEmail: string;
  readonly customerName: string | null;
  readonly fulfillmentType: OrderFulfillmentType;
  readonly finalTotalInToman: number;
  readonly reason?: string | null;
  readonly occurredAt: Date;
}

export interface OrderNotificationPort {
  enqueueOrderNotification(
    input: OrderStatusNotificationInput,
    transactionContext: TransactionContext,
  ): Promise<void>;
}
