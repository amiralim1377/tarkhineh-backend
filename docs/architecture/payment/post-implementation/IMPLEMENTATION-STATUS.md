# Payment Bounded Context — Implementation Status

> Status: **V1 Provider-Neutral Implementation Verified (Fake Gateway)** — real production PSP adapter (`OPEN-01`) and open product/ops decisions remain pending.

## Context Layout (`src/contexts/payment/`)

- `domain/` (pure TypeScript — zero NestJS, Prisma, HTTP, SDK, or env imports):
  - `types/`: `payment.types.ts` (statuses, enums, modes, actor types, currency `TOMAN`)
  - `errors/`: `payment-error-code.ts` (33 error codes), `payment-domain.errors.ts`
  - `events/`: `payment-domain-events.ts`
  - `value-objects/`: `payment-validation.helper.ts`, `payment-money.vo.ts`, `idempotency-key.vo.ts`, `gateway-provider-code.vo.ts`, `credential-secret-ref.vo.ts`, `payment-deadline.vo.ts`, `routing-entry.vo.ts`, `provider-transaction-ref.vo.ts`, `status-history-entry.vo.ts`
  - `entities/`: `payment.entity.ts` (aggregate root owning `PaymentAttempt`), `payment-attempt.entity.ts`, `merchant-account.entity.ts` (central Organization-owned), `payment-routing-policy.entity.ts`, `refund.entity.ts` (independent aggregate)
  - `policies/`: `gateway-routing.policy.ts`, `branch-rejection-refund.policy.ts`
- `contracts/`:
  - `payment-branch-rejection.contract.ts` (`PAYMENT_BRANCH_REJECTION_CONTRACT`)
- `application/`:
  - `errors/`: `payment-application.errors.ts`
  - `ports/`: `payment.repository.port.ts`, `merchant-and-routing.repository.port.ts`, `refund.repository.port.ts`, `payment-gateway.port.ts`, `payment-secret-resolver.port.ts`, `payment-supporting.ports.ts`
  - `read-models/` & `mappers/`: `payment.read-models.ts`, `payment-read-model.mapper.ts`
  - `services/`: `payment-routing.service.ts`, `payment-settlement.service.ts`, `payment-refund-execution.service.ts`, `payment-reconciliation.service.ts`, `payment-expiration.service.ts`, `payment-outbox-dispatcher.service.ts`, `payment-branch-rejection.service.ts`
  - `commands/`: `payment.commands.ts`, `routing.commands.ts`, `refund.commands.ts`
  - `queries/`: `payment.queries.ts`
- `infrastructure/`:
  - `persistence/`: `prisma-payment.repository.ts`, `prisma-merchant-and-routing.repository.ts`, `prisma-refund.repository.ts`, `prisma-payment-supporting.repositories.ts`, `prisma-payment-unique-constraint.util.ts`, `mappers/prisma-payment.mapper.ts`
  - `gateways/`: `payment-gateway.registry.ts`, `fake-payment-gateway.adapter.ts` (disabled when `NODE_ENV === 'production'` or `PAYMENT_ENABLE_FAKE_GATEWAY === 'false'`)
  - `secrets/`: `env-payment-secret.resolver.ts` (strict allowlist `PAYMENT_CREDENTIAL_<REF>`, regex `/^[A-Z][A-Z0-9_]{2,63}$/`)
  - `config/`: `payment-config.adapter.ts`
  - `order/`: `order-context-payment.adapter.ts`
  - `organization/`: `organization-context-payment-branch.adapter.ts`
  - `authorization/`: `access-control-payment-authorization.adapter.ts`
  - `jobs/`: `payment-background.jobs.ts` (BullMQ queues/workers: `payment-reconciliation`, `payment-expiration`, `payment-outbox`)
- `presentation/http/`:
  - `controllers/`: `customer-payments.controller.ts` (`CustomerPaymentsController`, `PaymentCallbacksController` with `@Auth(AuthType.None)`), `payment-admin.controller.ts`
  - `dto/`: `payment-request.dto.ts`, `payment-response.dto.ts`
- `payment.module.ts`, registered in `src/app.module.ts` with Pino redaction paths for secret/signature fields.

## Prisma & Cross-Context Integrations

- `prisma/models/payment.prisma`: 11 tables (`merchant_accounts`, `payment_routing_policies`, `payment_routing_entries`, `gateway_account_health`, `payments`, `payment_attempts`, `payment_status_history`, `refunds`, `refund_status_history`, `payment_callback_inbox`, `payment_outbox_events`), 17 enums, partial unique indexes (`payments_active_order_key`, `payment_attempts_active_payment_key`, `payment_attempts_succeeded_payment_key`, `payment_attempts_provider_tx_key`, `payment_routing_policies_org_default_key`, `payment_routing_policies_branch_key`, `refunds_source_key`, `refunds_provider_ref_key`).
- `prisma/models/order.prisma`: added `OrderPaymentStatus` enum, `paymentStatus` (`@default(UNPAID)`), `paidAt`.
- Forward migration: `prisma/migrations/20261230140354_add_payment_context/migration.sql` (applied to `tarkhineh_db` and `tarkhineh_test`).
- Strict DAG (zero `forwardRef` / zero cycles): `OrderModule -> PaymentModule -> OrderPaymentContractModule -> PrismaModule`.
  - `OrderPaymentContractModule` exports `ORDER_PAYMENT_CONTRACT` (`PrismaOrderPaymentContractService`).
  - `PaymentModule` exports `PAYMENT_BRANCH_REJECTION_CONTRACT` (`PaymentBranchRejectionService`).
  - `CancelOrderByStaffHandler` calls `createRefundRequestForBranchRejection` atomically inside the same `TransactionContext` via `afterUpdateInTransaction` when `latest.isPaid()`.
  - `Order.confirm` deliberately does **not** enforce `paymentStatus === PAID` pending ratification of `OPEN-05`.
- `AccessControl` & Seed: added `APPROVE` action, 5 payment resources, and 7 permissions (`ORGANIZATION_PAYMENTS_{READ,MANAGE,REFUNDS_REQUEST,REFUNDS_APPROVE}`, `BRANCH_PAYMENTS_{READ,ROUTING_MANAGE,REFUNDS_REQUEST}`); `npm run seed:ac` synced 97 permissions (`ORGANIZATION_OWNER`: 72, `BRANCH_MANAGER`: 41).
- `src/config/env.schema.ts`: added `PAYMENT_DEFAULT_TIMEOUT_SECONDS`, `PAYMENT_STALE_ATTEMPT_GRACE_SECONDS`, `PAYMENT_RECONCILIATION_INTERVAL_MS`, `PAYMENT_EXPIRATION_INTERVAL_MS`, `PAYMENT_OUTBOX_DISPATCH_INTERVAL_MS`, `PAYMENT_HEALTH_DEGRADED_THRESHOLD`, `PAYMENT_HEALTH_UNHEALTHY_THRESHOLD`, `PAYMENT_HEALTH_CIRCUIT_OPEN_SECONDS`, `PAYMENT_CALLBACK_BASE_URL`, `PAYMENT_ENABLE_FAKE_GATEWAY`.

## Verification Results (2026-12-30)

- `npx tsc --noEmit -p tsconfig.build.json` — exit 0
- `npm run build` — exit 0
- `npx oxlint --type-aware src/contexts/payment/ src/contexts/order/order-payment-contract.module.ts src/contexts/order/infrastructure/payment/ src/contexts/order/domain/entities/order.entity.ts` — 0 warnings, 0 errors (65 files)
- `npx vitest run src/contexts/payment/ src/contexts/order/` — 7 files, 37/37 passed (Payment domain 9/9, Payment application 5/5, Order 23/23)
- `npx vitest run --config ./vitest.config.integration.ts test/integration/payment/ test/integration/order/` — 2 files, 6/6 passed (Payment 2/2, Order 4/4)
- `npx vitest run --config ./vitest.config.e2e.ts test/e2e/payment/ test/e2e/order/` — 2 files, 4/4 passed (Payment 2/2, Order 2/2)

## Known Quirks & Limitations

- **Prisma 7 `partialIndexes` diff quirk:** `npx prisma migrate diff --from-config-datasource --to-schema prisma --exit-code` reports cosmetic formatting diffs on `payment_attempts_active_payment_key` and `payments_active_order_key` raw `WHERE` predicates; both indexes are present and enforced in integration tests.
- **Pre-existing unrelated test TS errors:** Full `npx tsc --noEmit` previously showed 94 pre-existing errors in unrelated `cart`/`menu`/`organization-management`/`promotion` spec files (untouched).
- **Outbox sink:** `payment_outbox_events` uses durable `FOR UPDATE SKIP LOCKED` leasing via BullMQ; its publisher currently logs structured events pending an external broker/subscriber mesh.
- **Real PSP & ops pending:** No real bank/PSP adapter is implemented yet (`OPEN-01`); `OPEN-02`, `OPEN-03` (provider conversion), `OPEN-05`, `OPEN-06`, `OPEN-08`, `OPEN-09`, `OPEN-10`, `OPEN-11`, `OPEN-12`, `OPEN-14`, `OPEN-15`, and `OPEN-16` remain open.
