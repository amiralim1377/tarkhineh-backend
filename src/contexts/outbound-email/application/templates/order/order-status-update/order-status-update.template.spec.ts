import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';

import { OutboundEmailTemplateError } from '../../../errors/outbound-email-template.error.js';
import { OrderStatusUpdateEmailTemplate } from './order-status-update.template.js';

describe('OrderStatusUpdateEmailTemplate (Unit)', () => {
  const configService = {
    get: (key: string) =>
      key === 'OUTBOUND_EMAIL_LOGO_URL'
        ? 'https://cdn.tarkhineh.test/logo.png'
        : undefined,
  } as unknown as ConfigService;

  it('renders localized Persian HTML and plain text email content', async () => {
    const template = new OrderStatusUpdateEmailTemplate(configService);
    const rendered = await template.render({
      email: 'customer@example.com',
      eventType: 'ORDER_PLACED',
      orderNumber: 'ORD-20261220-2345ABCD',
      branchNameFa: 'شعبه سعادت‌آباد',
      customerName: 'سارا',
      fulfillmentType: 'DELIVERY',
      finalTotalInToman: 228000,
      reason: null,
    });

    expect(rendered.to).toBe('customer@example.com');
    expect(rendered.subject).toContain('ORD-20261220-2345ABCD');
    expect(rendered.html).toContain('ORD-20261220-2345ABCD');
    expect(rendered.text.length).toBeGreaterThan(20);
  });

  it('rejects malformed payload with OutboundEmailTemplateError', async () => {
    const template = new OrderStatusUpdateEmailTemplate(configService);
    await expect(
      template.render({
        email: 'invalid-email',
        eventType: 'ORDER_PLACED',
      }),
    ).rejects.toThrow(OutboundEmailTemplateError);
  });
});
