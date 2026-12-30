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

- `prisma/models/payment.prisma`: added `payment_initiation_idempotency` and `payment_settlement_recoveries` alongside the core Payment, Attempt, Refund, Routing, Health, History, Callback Inbox, and Outbox tables; replaced partial `payments_active_order_key` with unconditional `payments_order_key` (`UNIQUE("orderId")`) under Option A; added `PaymentAttempt.initiationId`, `PaymentAttempt.refundedAmountInToman`, `EXCESS_SETTLED`, `EXCESS_PAYMENT`, `CANCELLED_ORDER_SETTLEMENT`, `PaymentInitiationStatus`, `PaymentCallbackInboxStatus`, and `PaymentSettlementRecoveryStatus`.
- `prisma/models/order.prisma`: added `OrderPaymentStatus` enum, `paymentStatus` (`@default(UNPAID)`), `paidAt`, and `OrderCancellationCategory` (`cancellationCategory`).
- Forward migrations: `prisma/migrations/20261230140354_add_payment_context/migration.sql`, `20261230200000_payment_remediation_expand/migration.sql`, and `20261230200100_payment_remediation_contract/migration.sql` (remediation migrations verified applied to `tarkhineh_test`).
- Strict DAG (zero `forwardRef` / zero cycles) & Canonical Lock Order (`orders -> payments -> payment_initiation_idempotency -> payment_attempts -> refunds -> history/outbox`): `OrderModule -> PaymentModule -> OrderPaymentContractModule -> PrismaModule`.
  - `OrderPaymentContractModule` exports `ORDER_PAYMENT_CONTRACT` (`PrismaOrderPaymentContractService`, including `findOrderPaymentSnapshotForUpdate`).
  - `PaymentModule` exports `PAYMENT_BRANCH_REJECTION_CONTRACT` (`PaymentBranchRejectionService`).
  - `CancelOrderByStaffHandler` (generic `OPERATIONAL_FAILURE` vs explicit `/reject` `BRANCH_REJECTED`) and `CancelOrderByCustomerHandler` (`CUSTOMER_REQUESTED`) invoke `PAYMENT_BRANCH_REJECTION_CONTRACT.onOrderCancelled` atomically inside the same `TransactionRunner` transaction; `PaymentSettlementService` evaluates `CancelledOrderRefundPolicy` if verified settlement arrives after cancellation.
  - `Order.confirm` deliberately does **not** enforce `paymentStatus === PAID` pending ratification of `OPEN-05`.
- `AccessControl` & Seed: added `APPROVE` action, 5 payment resources, and 7 permissions (`ORGANIZATION_PAYMENTS_{READ,MANAGE,REFUNDS_REQUEST,REFUNDS_APPROVE}`, `BRANCH_PAYMENTS_{READ,ROUTING_MANAGE,REFUNDS_REQUEST}`); `npm run seed:ac` synced 97 permissions (`ORGANIZATION_OWNER`: 72, `BRANCH_MANAGER`: 41).
- `src/config/env.schema.ts`: includes `PAYMENT_DEFAULT_TIMEOUT_SECONDS`, `PAYMENT_STALE_ATTEMPT_GRACE_SECONDS`, `PAYMENT_INITIATION_LEASE_SECONDS`, `PAYMENT_INITIATION_REPLAY_WINDOW_SECONDS`, `PAYMENT_RECONCILIATION_INTERVAL_MS`, `PAYMENT_EXPIRATION_INTERVAL_MS`, `PAYMENT_OUTBOX_DISPATCH_INTERVAL_MS`, `PAYMENT_HEALTH_DEGRADED_THRESHOLD`, `PAYMENT_HEALTH_UNHEALTHY_THRESHOLD`, `PAYMENT_HEALTH_CIRCUIT_OPEN_SECONDS`, `PAYMENT_CALLBACK_BASE_URL`, `PAYMENT_ENABLE_FAKE_GATEWAY`.

## Verification Results (2026-12-30 Remediation)

- `npx tsc --noEmit -p tsconfig.build.json` & `npm run build` — exit 0
- `npx oxlint --type-aware src/contexts/payment/ src/contexts/order/ src/prisma/` — 0 errors
- `npx vitest run src/contexts/payment/ src/contexts/order/ src/prisma/` — 10 files, 105/105 passed (Order domain 6/6 + value objects 7/7 + handlers/queries 12/12, Payment domain 11/11 + application 8/8, Prisma errors/runner 61/61)
- `npx vitest run --config ./vitest.config.integration.ts test/integration/payment/ test/integration/order/ test/integration/prisma/transaction/` — 4 files, 17/17 passed on `tarkhineh_test` (`prisma-payment` 2/2, `payment-remediation-concurrency` 6/6 covering Scenarios 1–10, `prisma-order-and-cross-context` 4/4, `prisma-transaction-runner` 5/5 including real PG `40P01` deadlock recovery)
- `npx vitest run --config ./vitest.config.e2e.ts test/e2e/payment/ test/e2e/order/` — 2 files, 5/5 passed (`payment.e2e-spec.ts` 3/3, `order.e2e-spec.ts` 2/2)
- `npx prisma validate`, `npx prisma migrate status` (`33` migrations on `tarkhineh_test`), Prettier check on all touched/new `.ts` files, `forwardRef` absence, and 18-module DAG acyclicity check — all passed

## Known Quirks & Limitations

- **Outbox sink (`LOCAL_LOG_V1`):** `payment_outbox_events` uses durable `FOR UPDATE SKIP LOCKED` leasing via BullMQ; `PaymentOutboxDispatcherService` currently dispatches events strictly to the local structured log sink (`sinkType: 'LOCAL_LOG_V1'`) and marks them `PUBLISHED`. There is **no** external broker or cross-context async subscriber in V1; synchronous Order/Refund updates occur atomically inside PostgreSQL transactions.
- **Unresolved business rules preserved:** No real bank/PSP adapter is implemented yet (`OPEN-01`); `OPEN-02`, `OPEN-03`, `OPEN-05` (customer-cancelled late-settlement refund rule vs cancellation fee), `OPEN-06` (global timeout duration/retroactive semantics), `OPEN-08`, `OPEN-09`, `OPEN-10`, `OPEN-11`, `OPEN-12` (gateway fee formula, currently `0`), `OPEN-14`, `OPEN-15`, and `OPEN-16` (branch-rejection refund amount, provisional full remaining refundable amount pending manager approval) remain explicitly open.
- **Unrelated test TS errors:** Full `npx tsc --noEmit` in unrelated `cart`/`menu`/`organization-management`/`promotion` spec files is outside Payment/Order scope.
