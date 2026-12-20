import { createElement } from 'react';
import type { ConfigService } from '@nestjs/config';
import { render as renderEmail } from 'react-email';

import { OUTBOUND_EMAIL_TEMPLATES } from '../../../../contracts/outbound-email-template-catalog.js';
import { OutboundEmailTemplateError } from '../../../errors/outbound-email-template.error.js';
import type { OutboundEmailContent } from '../../../ports/outbound-email-provider.port.js';
import type { OutboundEmailTemplate } from '../../outbound-email-template.js';
import {
  OrderStatusUpdateEmailView,
  type OrderStatusEmailEventType,
} from './order-status-update.view.js';

const TEMPLATE = OUTBOUND_EMAIL_TEMPLATES.ORDER_STATUS_UPDATE;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VALID_EVENT_TYPES: ReadonlySet<OrderStatusEmailEventType> = new Set([
  'ORDER_PLACED',
  'ORDER_CONFIRMED',
  'ORDER_READY',
  'ORDER_CANCELLED',
]);

const FULFILLMENT_LABELS = {
  DELIVERY: 'ارسال با پیک',
  PICKUP: 'تحویل حضوری',
  DINE_IN: 'سرو در سالن',
} as const;

type FulfillmentType = keyof typeof FULFILLMENT_LABELS;

const SUBJECT_TITLES: Record<OrderStatusEmailEventType, string> = {
  ORDER_PLACED: 'ثبت سفارش ترخینه',
  ORDER_CONFIRMED: 'تایید سفارش ترخینه',
  ORDER_READY: 'آماده‌شدن سفارش ترخینه',
  ORDER_CANCELLED: 'لغو سفارش ترخینه',
};

interface ValidatedOrderStatusPayload {
  readonly email: string;
  readonly eventType: OrderStatusEmailEventType;
  readonly orderNumber: string;
  readonly branchNameFa: string;
  readonly customerName: string | null;
  readonly fulfillmentType: FulfillmentType;
  readonly finalTotalInToman: number;
  readonly reason: string | null;
}

export class OrderStatusUpdateEmailTemplate implements OutboundEmailTemplate {
  readonly key = TEMPLATE.key;
  readonly version = TEMPLATE.version;

  constructor(private readonly configService: ConfigService) {}

  async render(payload: unknown): Promise<OutboundEmailContent> {
    const validated = this.validatePayload(payload);
    const logoUrl = this.configService
      .get<string>('OUTBOUND_EMAIL_LOGO_URL')
      ?.trim();

    if (!logoUrl) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    const fulfillmentLabel = FULFILLMENT_LABELS[validated.fulfillmentType];
    const finalTotalLabel = new Intl.NumberFormat('fa-IR').format(
      validated.finalTotalInToman,
    );

    const element = createElement(OrderStatusUpdateEmailView, {
      eventType: validated.eventType,
      orderNumber: validated.orderNumber,
      branchNameFa: validated.branchNameFa,
      customerName: validated.customerName,
      fulfillmentLabel,
      finalTotalLabel,
      reason: validated.reason,
      logoUrl,
    });

    const [html, text] = await Promise.all([
      renderEmail(element),
      renderEmail(element, { plainText: true }),
    ]);

    return {
      to: validated.email,
      subject: `${SUBJECT_TITLES[validated.eventType]} - ${validated.orderNumber}`,
      text,
      html,
    };
  }

  private validatePayload(payload: unknown): ValidatedOrderStatusPayload {
    if (
      typeof payload !== 'object' ||
      payload === null ||
      Array.isArray(payload)
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    const record = payload as Record<string, unknown>;
    const email = record.email;
    const eventType = record.eventType;
    const orderNumber = record.orderNumber;
    const branchNameFa = record.branchNameFa;
    const customerName = record.customerName;
    const fulfillmentType = record.fulfillmentType;
    const finalTotalInToman = record.finalTotalInToman;
    const reason = record.reason;

    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      email.trim() !== email ||
      !EMAIL_PATTERN.test(email)
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      typeof eventType !== 'string' ||
      !VALID_EVENT_TYPES.has(eventType as OrderStatusEmailEventType)
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      typeof orderNumber !== 'string' ||
      orderNumber.trim().length === 0 ||
      orderNumber.length > 64
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      typeof branchNameFa !== 'string' ||
      branchNameFa.trim().length === 0 ||
      branchNameFa.length > 200
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      customerName !== undefined &&
      customerName !== null &&
      (typeof customerName !== 'string' || customerName.length > 150)
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      typeof fulfillmentType !== 'string' ||
      !(fulfillmentType in FULFILLMENT_LABELS)
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      typeof finalTotalInToman !== 'number' ||
      !Number.isSafeInteger(finalTotalInToman) ||
      finalTotalInToman < 0
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    if (
      reason !== undefined &&
      reason !== null &&
      (typeof reason !== 'string' || reason.length > 500)
    ) {
      throw new OutboundEmailTemplateError('RENDER_FAILED');
    }

    return {
      email,
      eventType: eventType as OrderStatusEmailEventType,
      orderNumber: orderNumber.trim(),
      branchNameFa: branchNameFa.trim(),
      customerName:
        typeof customerName === 'string' && customerName.trim().length > 0
          ? customerName.trim()
          : null,
      fulfillmentType: fulfillmentType as FulfillmentType,
      finalTotalInToman,
      reason:
        typeof reason === 'string' && reason.trim().length > 0
          ? reason.trim()
          : null,
    };
  }
}
