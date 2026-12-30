import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }

  return value;
};

const optionalText = z.preprocess(
  emptyToUndefined,
  z.string().trim().min(1).optional(),
);

const optionalSecret = z.preprocess(
  emptyToUndefined,
  z.string().min(1).optional(),
);

const optionalPort = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1).max(65535).optional(),
);

const optionalSmtpSecure = z.preprocess(
  emptyToUndefined,
  z.enum(['true', 'false']).optional(),
);

const optionalPublicUrl = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .url()
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    }, 'API_PUBLIC_URL must use HTTP or HTTPS')
    .optional(),
);

const optionalHttpsUrl = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .url()
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === 'https:';
    }, 'OUTBOUND_EMAIL_LOGO_URL must use HTTPS')
    .optional(),
);

const frontendUrl = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .url()
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    }, 'FRONTEND_URL must use HTTP or HTTPS')
    .default('http://localhost:5173'),
);

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),

    PORT: z.coerce.number().int().min(1).max(65535).default(3000),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .optional(),

    DATABASE_URL: z.string().refine((value) => {
      try {
        const url = new URL(value);

        return (
          ['postgres:', 'postgresql:'].includes(url.protocol) &&
          url.hostname.length > 0
        );
      } catch {
        return false;
      }
    }, 'DATABASE_URL must be a valid PostgreSQL URL'),

    JWT_ACCESS_SECRET: z
      .string()
      .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),

    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(604800),
    AUTH_SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(2592000),

    GUEST_CART_SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(604800),

    CART_ABANDONMENT_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(604800),

    CART_INACTIVITY_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(2592000),

    PROMOTION_USAGE_EXPIRATION_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60_000),

    PRICING_COMPENSATION_RETRY_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30_000),

    ORDER_PROMOTION_RESERVATION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(900),

    // Payment configuration (OPEN-06: timeout duration configurable at platform level)
    PAYMENT_DEFAULT_TIMEOUT_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(900),
    PAYMENT_STALE_ATTEMPT_GRACE_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(120),
    PAYMENT_INITIATION_LEASE_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(120),
    PAYMENT_INITIATION_REPLAY_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(7_776_000),
    PAYMENT_RECONCILIATION_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(30_000),
    PAYMENT_EXPIRATION_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(60_000),
    PAYMENT_OUTBOX_DISPATCH_INTERVAL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15_000),
    PAYMENT_HEALTH_DEGRADED_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(2),
    PAYMENT_HEALTH_UNHEALTHY_THRESHOLD: z.coerce
      .number()
      .int()
      .positive()
      .default(5),
    PAYMENT_HEALTH_CIRCUIT_OPEN_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60),
    PAYMENT_CALLBACK_BASE_URL: optionalPublicUrl,
    PAYMENT_ENABLE_FAKE_GATEWAY: z.preprocess(
      emptyToUndefined,
      z.enum(['true', 'false']).optional(),
    ),

    EMAIL_VERIFICATION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(1800),

    PASSWORD_RESET_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(900),

    OUTBOUND_EMAIL_PAYLOAD_ENCRYPTION_KEY: z.string().refine((value) => {
      const decoded = Buffer.from(value, 'base64');
      return decoded.length === 32 && decoded.toString('base64') === value;
    }, 'OUTBOUND_EMAIL_PAYLOAD_ENCRYPTION_KEY must be a base64-encoded 32-byte key'),

    CORS_ORIGINS: z.string().default('http://localhost:5173'),

    REDIS_HOST: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).default('127.0.0.1'),
    ),

    REDIS_PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(65535).default(6379),
    ),

    RATE_LIMIT_KEY_PREFIX: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .regex(
          /^[A-Za-z0-9:_-]+$/,
          'RATE_LIMIT_KEY_PREFIX may contain only letters, numbers, colons, underscores, and hyphens',
        )
        .default('tarkhineh:rate-limit:v1'),
    ),

    BULLMQ_PREFIX: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).default('bull'),
    ),

    EMAIL_TOKEN_ENCRYPTION_KEY: z.string().refine((value) => {
      const decoded = Buffer.from(value, 'base64');

      return decoded.length === 32 && decoded.toString('base64') === value;
    }, 'EMAIL_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key'),

    SMTP_HOST: optionalText,
    SMTP_PORT: optionalPort,
    SMTP_SECURE: optionalSmtpSecure,
    SMTP_USER: optionalText,
    SMTP_PASSWORD: optionalSecret,
    SMTP_FROM: optionalText,
    API_PUBLIC_URL: optionalPublicUrl,
    OUTBOUND_EMAIL_LOGO_URL: optionalHttpsUrl,
    FRONTEND_URL: frontendUrl,
  })
  .superRefine((env, ctx) => {
    if (
      env.NODE_ENV === 'production' &&
      new URL(env.FRONTEND_URL).protocol !== 'https:'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['FRONTEND_URL'],
        message: 'FRONTEND_URL must use HTTPS in production',
      });
    }

    const smtpConfigured = [
      env.SMTP_HOST,
      env.SMTP_USER,
      env.SMTP_PASSWORD,
      env.SMTP_FROM,
    ].some((value) => value !== undefined);

    const smtpRequiredFields = [
      ['SMTP_HOST', env.SMTP_HOST],
      ['SMTP_USER', env.SMTP_USER],
      ['SMTP_PASSWORD', env.SMTP_PASSWORD],
      ['SMTP_FROM', env.SMTP_FROM],
      ['API_PUBLIC_URL', env.API_PUBLIC_URL],
      ['OUTBOUND_EMAIL_LOGO_URL', env.OUTBOUND_EMAIL_LOGO_URL],
    ] as const;

    if (env.NODE_ENV === 'production' && !smtpConfigured) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_HOST'],
        message: 'SMTP configuration is required in production',
      });

      return;
    }

    if (!smtpConfigured) {
      return;
    }

    for (const [key, value] of smtpRequiredFields) {
      if (value === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when SMTP is configured`,
        });
      }
    }

    if (
      env.NODE_ENV === 'production' &&
      env.API_PUBLIC_URL !== undefined &&
      new URL(env.API_PUBLIC_URL).protocol !== 'https:'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['API_PUBLIC_URL'],
        message: 'API_PUBLIC_URL must use HTTPS in production',
      });
    }
  });
