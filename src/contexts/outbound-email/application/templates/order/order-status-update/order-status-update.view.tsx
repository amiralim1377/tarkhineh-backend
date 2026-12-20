import { Heading, Hr, Section, Text } from 'react-email';
import type { CSSProperties } from 'react';

import { EmailLayout } from '../../shared/layout/email-layout.js';

export type OrderStatusEmailEventType =
  | 'ORDER_PLACED'
  | 'ORDER_CONFIRMED'
  | 'ORDER_READY'
  | 'ORDER_CANCELLED';

export interface OrderStatusUpdateEmailViewProps {
  readonly eventType: OrderStatusEmailEventType;
  readonly orderNumber: string;
  readonly branchNameFa: string;
  readonly customerName: string | null;
  readonly fulfillmentLabel: string;
  readonly finalTotalLabel: string;
  readonly reason: string | null;
  readonly logoUrl: string;
}

const EVENT_COPY: Record<
  OrderStatusEmailEventType,
  {
    readonly preview: string;
    readonly eyebrow: string;
    readonly heading: string;
    readonly message: string;
  }
> = {
  ORDER_PLACED: {
    preview: 'سفارش شما با موفقیت در ترخینه ثبت شد.',
    eyebrow: 'ثبت سفارش',
    heading: 'سفارش شما دریافت شد',
    message: 'سفارش شما با موفقیت ثبت شد و در انتظار تایید شعبه است.',
  },
  ORDER_CONFIRMED: {
    preview: 'سفارش شما توسط شعبه تایید شد.',
    eyebrow: 'تایید سفارش',
    heading: 'سفارش شما تایید شد',
    message: 'شعبه سفارش شما را تایید کرد و مراحل آماده‌سازی آغاز خواهد شد.',
  },
  ORDER_READY: {
    preview: 'سفارش شما آماده تحویل است.',
    eyebrow: 'آماده تحویل',
    heading: 'سفارش شما آماده است',
    message: 'سفارش شما آماده شده و مطابق روش انتخابی تحویل داده می‌شود.',
  },
  ORDER_CANCELLED: {
    preview: 'وضعیت سفارش شما به لغوشده تغییر یافت.',
    eyebrow: 'لغو سفارش',
    heading: 'سفارش شما لغو شد',
    message: 'متاسفانه سفارش شما لغو شده است.',
  },
};

const styles: Record<string, CSSProperties> = {
  eyebrow: {
    color: '#396F4B',
    fontFamily: '"Estedad", Tahoma, Arial, sans-serif',
    fontSize: '12px',
    fontWeight: '700',
    lineHeight: '1.8',
    margin: '0 0 12px',
    textAlign: 'right',
  },
  heading: {
    color: '#353535',
    fontFamily: '"Estedad", Tahoma, Arial, sans-serif',
    fontSize: '24px',
    fontWeight: '700',
    lineHeight: '1.6',
    margin: '0 0 18px',
    textAlign: 'right',
  },
  paragraph: {
    color: '#535353',
    fontFamily: '"Estedad", Tahoma, Arial, sans-serif',
    fontSize: '15px',
    fontWeight: '400',
    lineHeight: '2',
    margin: '0 0 14px',
    textAlign: 'right',
  },
  summaryBox: {
    backgroundColor: '#F9FAF9',
    border: '1px solid #E5EAE6',
    borderRadius: '8px',
    padding: '14px 16px',
    margin: '16px 0 20px',
  },
  summaryRow: {
    color: '#353535',
    fontFamily: '"Estedad", Tahoma, Arial, sans-serif',
    fontSize: '14px',
    lineHeight: '1.9',
    margin: '0 0 6px',
    textAlign: 'right',
  },
  divider: {
    borderColor: '#EDEDED',
    margin: '12px 0 18px',
  },
  smallText: {
    color: '#757575',
    fontFamily: '"Estedad", Tahoma, Arial, sans-serif',
    fontSize: '13px',
    lineHeight: '1.9',
    margin: '0',
    textAlign: 'right',
  },
};

export function OrderStatusUpdateEmailView({
  eventType,
  orderNumber,
  branchNameFa,
  customerName,
  fulfillmentLabel,
  finalTotalLabel,
  reason,
  logoUrl,
}: OrderStatusUpdateEmailViewProps) {
  const copy = EVENT_COPY[eventType];
  const greeting = customerName ? `${customerName} عزیز،` : 'مشتری گرامی،';

  return (
    <EmailLayout
      previewText={copy.preview}
      logoUrl={logoUrl}
      footerMessage="این ایمیل به‌صورت خودکار از طرف ترخینه ارسال شده است."
      lang="fa"
      dir="rtl"
    >
      <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
      <Heading as="h1" style={styles.heading}>
        {copy.heading}
      </Heading>
      <Text style={styles.paragraph}>{greeting}</Text>
      <Text style={styles.paragraph}>{copy.message}</Text>

      <Section style={styles.summaryBox}>
        <Text style={styles.summaryRow}>شماره سفارش: {orderNumber}</Text>
        <Text style={styles.summaryRow}>شعبه: {branchNameFa}</Text>
        <Text style={styles.summaryRow}>روش دریافت: {fulfillmentLabel}</Text>
        <Text style={styles.summaryRow}>
          مبلغ نهایی: {finalTotalLabel} تومان
        </Text>
        {eventType === 'ORDER_CANCELLED' && reason && (
          <Text style={styles.summaryRow}>دلیل لغو: {reason}</Text>
        )}
      </Section>

      <Hr style={styles.divider} />
      <Text style={styles.smallText}>
        از انتخاب ترخینه سپاسگزاریم. برای پیگیری سفارش می‌توانید به حساب کاربری
        خود مراجعه کنید.
      </Text>
    </EmailLayout>
  );
}
