import { Inject, Injectable } from '@nestjs/common';

import type { TransactionContext } from '../../../../shared/application/ports/transaction-runner.port.js';
import {
  OUTBOUND_EMAIL_ENQUEUE,
  type OutboundEmailEnqueuePort,
} from '../../../outbound-email/contracts/outbound-email-enqueue.contract.js';
import { OUTBOUND_EMAIL_TEMPLATES } from '../../../outbound-email/contracts/outbound-email-template-catalog.js';
import type {
  OrderNotificationPort,
  OrderStatusNotificationInput,
} from '../../application/ports/order-notification.port.js';

@Injectable()
export class OutboundEmailOrderNotificationAdapter
  implements OrderNotificationPort
{
  constructor(
    @Inject(OUTBOUND_EMAIL_ENQUEUE)
    private readonly outboundEmailEnqueue: OutboundEmailEnqueuePort,
  ) {}

  async enqueueOrderNotification(
    input: OrderStatusNotificationInput,
    transactionContext: TransactionContext,
  ): Promise<void> {
    const template = OUTBOUND_EMAIL_TEMPLATES.ORDER_STATUS_UPDATE;

    await this.outboundEmailEnqueue.enqueue(
      {
        idempotencyKey: `order-notification:${input.orderId}:${input.eventType}`,
        lane: 'TRANSACTIONAL',
        templateKey: template.key,
        payloadVersion: template.version,
        payload: {
          email: input.recipientEmail,
          eventType: input.eventType,
          orderNumber: input.orderNumber,
          branchNameFa: input.branchNameFa,
          customerName: input.customerName,
          fulfillmentType: input.fulfillmentType,
          finalTotalInToman: input.finalTotalInToman,
          reason: input.reason ?? null,
        },
        aggregateType: 'Order',
        aggregateId: input.orderId,
      },
      transactionContext,
    );
  }
}
