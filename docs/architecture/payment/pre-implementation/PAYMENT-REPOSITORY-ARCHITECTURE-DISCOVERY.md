# Payment Bounded Context — Repository Architecture Discovery Report

> **Stage:** 1 (Repository Architecture Discovery — strict read-only codebase inspection completed)
> **Repository:** `/home/amirali/Desktop/tarkhineh-backend`
> **Date:** 2026-12-30
> **Git State at Discovery Start:** Clean working tree (no uncommitted user changes present)

---

## 1. Actual Repository Architecture Structure

### Confirmed

- **Runtime & Toolchain** (`package.json`, `tsconfig.json`, `tsconfig.build.json`, `.oxlintrc.json`, `nest-cli.json`):
  - Node ESM (`"type": "module"`, `"module": "nodenext"`, `"moduleResolution": "nodenext"`); internal TypeScript relative imports use `.js` extensions.
  - TypeScript `^6.0.2` (`strict: true`, `strictPropertyInitialization: false`, `isolatedModules: true`, `target: ES2023`).
  - NestJS `^12.0.1` with `@nestjs/cqrs` `^12.1.0`, `@nestjs/config`, `@nestjs/bullmq`, `@nestjs/schedule`, `@nestjs/swagger`, `@nestjs/throttler`, `nestjs-pino`.
  - Prisma `^7.10.1` with `@prisma/adapter-pg` driver adapter, multi-file schema under `prisma/` (`prisma.config.ts`, `prisma/schema.prisma`, `prisma/models/*.prisma`), generated client at `src/generated/prisma/`, and `previewFeatures = ["partialIndexes"]`.
  - Validation via `class-validator` / `class-transformer` for HTTP DTOs (`src/app.create.ts`: `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, `validationError: { target: false, value: false }`, custom `createValidationException`) and `zod` `^4.6.7` for environment validation (`src/config/env.schema.ts`).
  - Linting via `oxlint --type-aware src/ test/` with `typescript/no-floating-promises: "error"`.
  - Testing via Vitest 4 (`vitest.config.ts` for unit tests in `src/**/*.spec.ts`, `vitest.config.integration.ts` for `test/integration/**/*.integration.spec.ts` with `fileParallelism: false`, `vitest.config.e2e.ts` for `test/e2e/**/*.e2e-spec.ts` with `fileParallelism: false`).
- **Database & Queue Infrastructure** (`compose.yaml`, verified via `docker compose ps`):
  - PostgreSQL 18 (`postgres:18-alpine`, healthy on `127.0.0.1:5433`).
  - Redis 7 (`redis:7-alpine`, healthy on `127.0.0.1:6379`, AOF enabled, `noeviction`).
- **Application Bootstrap & Global Pipeline** (`src/app.module.ts`, `src/app.create.ts`):
  - Global `ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema })`.
  - Global `BullModule.forRootAsync` with Redis connection and `BULLMQ_PREFIX`.
  - Global `ScheduleModule.forRoot()`.
  - Global `LoggerModule` (`nestjs-pino`) generating a fresh UUID `X-Request-Id` per request and redacting sensitive headers/fields (`authorization`, `cookie`, `set-cookie`, `password`, `token`, etc. — note: payment secret keys are not yet listed in redact paths).
  - Global guards in strict order: `ThrottlerGuard` (`APP_GUARD`) → `AuthenticationGuard` (`APP_GUARD`, fail-closed default `AuthType.Bearer`; `@Auth(AuthType.None)` required for public callbacks/webhooks).
  - Global exception filter: `GlobalHttpExceptionFilter` (`APP_FILTER`) mapping `AppError` subclasses to RFC 9457 Problem Details via `src/shared/presentation/http/http-error-mapper.ts`.
- **Bounded Contexts** (`src/contexts/`):
  - `access-control`
  - `cart`
  - `identity-access`
  - `menu`
  - `order`
  - `organization-management`
  - `outbound-email`
  - `pricing`
  - `promotion`
  - Payment does not exist yet in `src/contexts/` or `prisma/models/` (verified via grep and directory scan; only an incidental test string `'PAYMENT_CANCELLED'` exists in `src/contexts/promotion/domain/entities/coupon-and-usage.entity.spec.ts`).

---

## 2. Conventions Followed by Existing Bounded Contexts

### Confirmed

- **Layered Folder Convention** (`src/contexts/<context>/`):
  - `domain/`: Pure TypeScript (no NestJS, no Prisma, no HTTP, no cross-context imports). Contains `types/`, `errors/`, `events/`, `value-objects/`, `entities/` (and optionally `policies/`, `services/`).
  - `application/`: `commands/<use-case>/`, `queries/<use-case>/`, `ports/`, `errors/`, `read-models/`, `mappers/`, optionally `services/`.
  - `infrastructure/`: `persistence/` (Prisma repositories + `mappers/` + unique constraint helpers), `authorization/`, `jobs/`, `scheduling/`, and cross-context anti-corruption adapters (e.g., `order/infrastructure/cart/`, `order/infrastructure/pricing/`).
  - `presentation/http/`: `controllers/`, `dto/` (request, params, response DTOs with Swagger decorators).
  - `contracts/`: Public cross-context interfaces, DI Symbol tokens, contract view types, and contract errors exported from `<Context>Module`.
- **Domain Modeling Conventions**:
  - Entities extend `Entity<UniqueId>` (`src/shared/domain/entities/entity.ts`). Identifiers wrap UUID strings via `UniqueId` (`src/shared/domain/value-objects/unique-id.vo.ts`).
  - Domain errors extend `DomainError` (`src/shared/domain/errors/domain-error.ts`, default `ERROR_CATEGORY.BUSINESS_RULE`) which extends `AppError` (`src/shared/errors/app-error.ts`) with `code`, `category`, public-safe `params`, and internal-only `metadata`.
  - Application errors extend `ApplicationError` (`src/shared/application/errors/application-error.ts`) with explicit `ErrorCategory` (`VALIDATION`, `AUTHENTICATION`, `AUTHORIZATION`, `NOT_FOUND`, `CONFLICT`, `BUSINESS_RULE`, `RATE_LIMITED`, `DEPENDENCY_UNAVAILABLE`, `REQUEST_ERROR`).
  - State transitions are enforced inside aggregate methods with `create()` and `reconstitute()` static factories, explicit timestamp validation, and optimistic concurrency via `version: Int`.
  - Monetary values use integer Toman in domain and `BigInt` in Prisma (`prisma/models/order.prisma`, `prisma/models/pricing.prisma`). Conversion checks `0n <= value <= BigInt(Number.MAX_SAFE_INTEGER)` (`src/contexts/order/domain/value-objects/order-money.vo.ts`, `src/contexts/pricing/domain/value-objects/money.vo.ts`).
  - **Important finding:** Three contexts each define their own local money VO (`OrderMoney`, `pricing/Money`, `promotion/MonetaryAmount`) — there is no shared `Money` VO in `src/shared/domain/`.
- **Application Layer Conventions**:
  - CQRS via `@CommandHandler` / `@QueryHandler` registered in module `providers`, invoked from controllers via `CommandBus` / `QueryBus`.
  - Cross-context dependencies pass through `application/ports/*.port.ts` implemented by infrastructure adapters calling the target context's `contracts/*.contract.ts` exported DI token (e.g., `OrderModule` → `CartContextOrderCartAdapter` → `CART_CHECKOUT_SERVICE`).
  - Authorization is enforced inside application handlers via an authorization port backed by `ACCESS_CONTROL_AUTHORIZATION.checkPermission(...)` (`src/contexts/access-control/contracts/authorization.contract.ts`).
  - **Idempotency pattern** (`src/contexts/order/application/commands/place-order-from-cart/place-order-from-cart.handler.ts`, `prisma/models/order.prisma`): Nullable `idempotencyKey` paired with SHA-256 `requestFingerprint`, protected by a partial unique index `WHERE "idempotencyKey" IS NOT NULL`, catching unique violations via Prisma 7 driver-adapter-aware helper `isOrderUniqueConstraintViolation` (`src/contexts/order/infrastructure/persistence/prisma-order-unique-constraint.util.ts`) to replay the winning record on matching fingerprint or reject with conflict on mismatch.
  - **No automatic event bus:** `Order.pullDomainEvents()` pulls in-memory events from the aggregate and *only logs them* (`src/contexts/order/application/commands/order-lifecycle.helper.ts`). Grep across `src/` found zero usages of `EventBus`, `IEventHandler`, or `@EventsHandler`.
- **Infrastructure & Persistence Conventions**:
  - Repositories accept optional `transactionContext?: TransactionContext` (`src/contexts/order/application/ports/order.repository.port.ts`, `src/contexts/order/infrastructure/persistence/prisma-order.repository.ts`), downcasting strictly inside infrastructure to `PrismaTransactionContext` (`src/prisma/transaction/prisma-transaction-context.ts`).
  - Optimistic locking uses `updateMany({ where: { id, version: expectedVersion }, data: { ..., version: expectedVersion + 1 } })` and throws an explicit concurrency error if `count === 0` (`prisma-order.repository.ts`, `prisma-promotion-transaction.runner.ts`).
  - Database errors are translated via `normalizePrismaError(error)` (`src/prisma/errors/prisma-error-translator.ts`), mapping connectivity/timeout codes to `DependencyUnavailableError`.
  - **Prisma 7 driver-adapter constraint parsing:** `P2002` constraint metadata may reside inside `error.meta.driverAdapterError.cause.constraint` instead of `error.meta.target` (`src/contexts/order/infrastructure/persistence/prisma-order-unique-constraint.util.ts`).
- **Presentation & HTTP Conventions**:
  - Controllers use `@ApiTags`, `@Auth(...)`, `@ApiBearerAuth()`, `@HttpCode(...)`, `@ApiOperation`, `@ApiOkResponse` / `@ApiCreatedResponse`, and `@ApiProblem*Response` decorators (`src/shared/presentation/http/api-problem-response.decorator.ts`).
  - Resource-scoped staff routes live under `@Controller('organizations/:organizationId')` (`src/contexts/order/presentation/http/controllers/branch-orders.controller.ts`), while customer routes live under resource roots like `@Controller('orders')` (`customer-orders.controller.ts`).
  - `Idempotency-Key` header is validated as 1–128 visible non-whitespace ASCII characters (`customer-orders.controller.ts`).
- **Access Control Seed Convention** (`src/contexts/access-control/domain/permissions/permission-catalog.ts`, `prisma/seed/access-control-seed.ts`):
  - Permissions are strictly enumerated in `PERMISSION_CODE` + `PERMISSION_CATALOG` (with `en`/`fa` metadata, `resourceLevel`, `resource`, `action`, `delegable`).
  - `SYSTEM_ROLE_PERMISSION_SETS` in `prisma/seed/access-control-seed.ts` are **explicit static sets** — adding a new permission never silently expands `ORGANIZATION_OWNER` or `BRANCH_MANAGER`.
  - Currently zero payment or refund permission codes exist.

---

## 3. Shared Abstractions Available to Payment

### Confirmed

| Abstraction | Token / Path | Behavior |
|---|---|---|
| `TransactionRunner` | `TRANSACTION_RUNNER` (`src/shared/application/ports/transaction-runner.port.ts`) / `PrismaTransactionRunner` (`src/prisma/transaction/prisma-transaction-runner.ts`) | Interactive Prisma `$transaction` wrapper supporting `isolationLevel`, `maxWaitMs`, `timeoutMs`, retry loop with exponential backoff + full jitter on `P2034` and custom `shouldRetry`, and `normalizePrismaError`. Returns opaque `TransactionContext`. |
| `PrismaTransactionContext` | `src/prisma/transaction/prisma-transaction-context.ts` | Infrastructure wrapper holding `Prisma.TransactionClient` behind `TRANSACTION_CONTEXT` symbol. |
| `Clock` | `CLOCK` (`src/shared/application/ports/clock.port.ts`) / `SystemClock` | Injectable `now(): Date`. |
| `LoggerPort` | `LOGGER_PORT` (`src/shared/application/ports/logger.port.ts`) / `PinoLoggerAdapter` | Structured logging (`debug`, `info`, `warn`, `error`). |
| `SecureTokenFactory` | `SECURE_TOKEN_FACTORY` (`src/shared/application/ports/secure-token-factory.port.ts`) / `CryptoSecureTokenFactory` | Cryptographic random token issuance and hashing. |
| `RecurringJobSchedulerPort` | `RECURRING_JOB_SCHEDULER_PORT` (`src/shared/application/ports/recurring-job-scheduler.port.ts`) / `BullMqRecurringJobSchedulerAdapter` | BullMQ repeatable job upsert/remove abstraction used by `PromotionUsageExpirationScheduler` and `PricingCompensationRecoveryScheduler` in `onApplicationBootstrap`. |
| `PaginationProvider` | `src/shared/application/pagination/pagination.provider.ts` | Offset pagination helper exported by `PaginationModule` via `SharedModule`. |
| `Entity<TId>`, `UniqueId`, `DomainError`, `ApplicationError`, `AppError` | `src/shared/domain/**`, `src/shared/application/errors/**`, `src/shared/errors/**` | Standard base classes and error categorization. |
| `OutboundEmailEnqueuePort` | `OUTBOUND_EMAIL_ENQUEUE` (`src/contexts/outbound-email/contracts/outbound-email-enqueue.contract.ts`) | Transactional email outbox enqueue accepting caller's `TransactionContext`. Note: this is an **email-only** outbox (`OutboundEmailMessage`), NOT a general domain-event outbox. |

### Transaction Infrastructure Comparison: `TransactionRunner` vs. Context-Specific `UnitOfWork`

| Context | Pattern Used | Key Evidence |
|---|---|---|
| `order` | Shared `TRANSACTION_RUNNER` + optional `transactionContext?: TransactionContext` on repositories & cross-context ports (`CART_CHECKOUT_SERVICE`, `OUTBOUND_EMAIL_ENQUEUE`) | `src/contexts/order/application/commands/place-order-from-cart/place-order-from-cart.handler.ts`, `order-lifecycle.helper.ts`, `prisma-order.repository.ts` |
| `cart` | Context-specific `CartUnitOfWork` wrapping shared `TRANSACTION_RUNNER` (for internal Cart ops) AND `PrismaCartCheckoutService` accepting `TransactionContext` (for cross-context Order checkout) | `src/contexts/cart/application/ports/cart-unit-of-work.port.ts`, `src/contexts/cart/infrastructure/persistence/prisma-cart.unit-of-work.ts`, `src/contexts/cart/infrastructure/checkout/prisma-cart-checkout.service.ts` |
| `access-control` | Context-specific `AccessControlUnitOfWork` (`Serializable` isolation, retry on `P2034` / `RetryableAccessControlTransactionError`, instantiates all 4 tx-bound adapters per tx) | `src/contexts/access-control/application/ports/access-control-unit-of-work.port.ts`, `prisma-access-control.unit-of-work.ts` |
| `organization-management` | 4 narrow context-specific UoWs bundling repository + email enqueue ports | `src/contexts/organization-management/application/ports/organization-management-unit-of-work.port.ts`, `organization-management.module.ts` |
| `promotion` | Context-specific `PromotionUnitOfWork` with raw `SELECT ... FOR UPDATE` locks and `pg_advisory_xact_lock` inside `PrismaPromotionTransactionContext` | `src/contexts/promotion/infrastructure/persistence/prisma-promotion-transaction.runner.ts` |

**Confirmed insight:** `AccessControl` and `OrganizationManagement` UoWs predate or exist independently of the newer `TRANSACTION_RUNNER` + `TransactionContext` pattern adopted by `Order`, `Cart`, and `OutboundEmail`. Moreover, `TransactionRunner` already supports `isolationLevel`, `maxWaitMs`, `timeoutMs`, and retry policies — capabilities that `PromotionUnitOfWork` lacks.

---

## 4. Patterns That Should Be Reused

### Confirmed / Recommended

- **Reuse `TRANSACTION_RUNNER` + `TransactionContext` directly** (Recommended): Follow the `Order` / `Cart` / `OutboundEmail` pattern — pass `transactionContext?: TransactionContext` to Payment repositories and cross-context transactional ports (such as Order payment settlement / Branch-rejection refund request creation). This allows atomic cross-context writes (e.g., settling a PaymentAttempt AND updating Order payment state, or cancelling a paid Order AND creating its idempotent RefundRequest) in **one single database transaction** without introducing a redundant `PaymentUnitOfWork` wrapper.
- **Reuse `CLOCK`, `LOGGER_PORT`, `SECURE_TOKEN_FACTORY`, `RECURRING_JOB_SCHEDULER_PORT`, `PaginationModule`** (Recommended).
- **Reuse BullMQ Scheduler + Processor pattern** from `Pricing` and `Promotion` (`pricing-compensation-recovery.scheduler.ts` / `.processor.ts`) for reconciliation, stuck-attempt recovery, payment expiration, and refund retry/reconciliation jobs. Note: `OutboundEmailReconciler` uses `@Interval` from `@nestjs/schedule` with an in-memory `isRunning` flag; BullMQ repeatable jobs with DB leases/conditional updates are preferable for Payment because they distribute across instances and avoid overlapping timers.
- **Reuse `ACCESS_CONTROL_AUTHORIZATION` contract** (`checkPermission`) for Payment/Refund RBAC authorization with new explicit permissions added to `permission-catalog.ts` and `SYSTEM_ROLE_PERMISSION_SETS`.
- **Reuse `P2002` Prisma 7 driver-adapter-aware constraint inspection pattern** from `prisma-order-unique-constraint.util.ts` (extract a small local helper in Payment persistence; do not modify Order).
- **Reuse `ORDER_MONEY` / `BigInt` safety rules**: Non-negative integer Toman in domain, `BigInt` in PostgreSQL, explicit `0n <= v <= BigInt(Number.MAX_SAFE_INTEGER)` guards, and BigInt arithmetic for sums/subtractions to avoid precision loss or overflow.
- **Reuse `UniqueId`, `Entity`, `DomainError`, `ApplicationError`, RFC 9457 Problem Details decorators, and `envSchema` (`zod`)**.
- **Reuse `Idempotency-Key` + SHA-256 `requestFingerprint` + partial unique index pattern** from `Order`.

---

## 5. Patterns That Should Not Be Copied Blindly

### Recommended

- **Do NOT create a `PaymentUnitOfWork` merely because `AccessControl`, `Promotion`, or `OrganizationManagement` have UoW interfaces:** Those UoWs duplicate transaction lifecycle code and make cross-context atomic transactions harder (`Payment` + `Order` in one transaction requires passing the shared `TransactionContext`). Only introduce a Payment-specific locking helper inside repositories if row-level `SELECT ... FOR UPDATE` is needed (which works directly with `PrismaTransactionContext.getClient()`).
- **Do NOT use in-memory `@Interval` polling like `OutboundEmailReconciler` as the sole scheduler for financial jobs:** Prefer BullMQ repeatable jobs (`RECURRING_JOB_SCHEDULER_PORT`) combined with database row-level leases (`lockedUntil` / conditional status updates).
- **Do NOT rely on `pullDomainEvents()` + logging for financially critical cross-context workflows** (such as Branch rejection → automatic RefundRequest creation, or Payment verification → Order paid notification). Because this repository has **no general domain-event bus or generic durable Outbox**, relying on logged in-memory events would silently drop refund requests or order settlement updates!
- **Do NOT create trivial 1-method pass-through abstractions or duplicate `Order`'s 10 separate tiny ports** where a cohesive port suffices.
- **Do NOT swallow Prisma errors inside a custom UoW using fragile `error.name` heuristics** (seen in `prisma-promotion-transaction.runner.ts` lines 611–620). Always explicitly rethrow domain/repository errors and pass infrastructure errors through `normalizePrismaError`.
- **Do NOT put `console.log`, raw gateway payloads, tokens, or secrets into logs:** Add payment secret redaction paths to `LoggerModule` if needed and sanitize adapter errors.
- **Do NOT put `findCustomerById` or external lookups inside an active DB transaction:** Note that `order-lifecycle.helper.ts` line 103 calls `customerPort.findCustomerById` inside `transactionRunner.execute(...)`; Payment must keep all external HTTP/gateway calls and unnecessary reads strictly **outside** database transactions.

---

## 6. Relevant Integration Points with Existing Contexts

### Confirmed

| Context | Existing Contract / File | Current Capabilities | Missing for Payment |
|---|---|---|---|
| `order` | `src/contexts/order/order.module.ts` (currently exports **nothing**!), `prisma/models/order.prisma`, `src/contexts/order/domain/entities/order.entity.ts`, `src/contexts/order/application/ports/order-read.repository.port.ts` | Manages `OrderStatus` (`PENDING`, `CONFIRMED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`), `pricingQuoteId` (unique), `finalTotalInToman` (`BigInt`), `organizationId`, `branchId`, `customerId`, `promotionReservationStatus`. `OrderReadRepository` only exposes paginated list queries — no `findById` or payment contract. | **No payment status, no paid timestamp, no exported contract** to read a payable Order, notify Order of verified payment settlement, or notify Payment of Branch rejection of a paid Order. |
| `pricing` | `src/contexts/pricing/contracts/pricing-quote.contract.ts`, `prisma/models/pricing.prisma` | Exports `PRICING_QUOTE_SERVICE` (`createEmptyQuote`, `calculateCartQuote`, `issueOrderQuote`). Stores `PriceQuote` with `finalTotalInToman` (`BigInt`), `currency` (`TOMAN`), `appliedCharges`, `appliedPromotions`, `tax`. | **No gateway fee field or charge rule** in `PriceQuoteContractView` or `PriceQuote` schema; no `findQuoteById` contract method (Order already snapshots `pricingQuoteId` + `finalTotalInToman`). |
| `organization-management` | `src/contexts/organization-management/contracts/organization-branch-lookup.contract.ts` | Exports `ORGANIZATION_BRANCH_LOOKUP` (`findOrganizationById`, `findBranchById`, `findBranchesByOrganizationAndIds`). | Sufficient for validating Organization/Branch existence, ownership, and `ACTIVE` status. No Merchant Account concept exists yet (Payment owns Merchant Account configuration). |
| `access-control` | `src/contexts/access-control/contracts/authorization.contract.ts`, `permission-codes.contract.ts`, `src/contexts/access-control/domain/permissions/permission-catalog.ts`, `prisma/seed/access-control-seed.ts` | Exports `ACCESS_CONTROL_AUTHORIZATION` (`checkPermission`). | Missing Payment & Refund permission codes (both `ORGANIZATION_*` and `BRANCH_*` read/manage/approve as appropriate) and explicit static entries in `SYSTEM_ROLE_PERMISSION_SETS`. |
| `identity-access` | `src/contexts/identity-access/contracts/user-lookup.contract.ts`, `presentation/http/auth/decorators/auth.decorator.ts` | Exports `IDENTITY_ACCESS_USER_LOOKUP` (`findStatusById`, `findProfileById`). Global `AuthenticationGuard` protects routes by default (`@Auth(AuthType.Bearer, AuthType.Cookie)` or `@Auth(AuthType.None)` for provider callbacks). | Sufficient for customer status/profile lookup and authentication. |
| `outbound-email` | `src/contexts/outbound-email/contracts/outbound-email-enqueue.contract.ts`, `outbound-email-template-catalog.ts` | Transactional email enqueue accepting `TransactionContext`. | Optional for payment/refund email notifications (not required for V1 financial correctness). |
| `promotion` | `src/contexts/promotion/contracts/promotion-usage.contract.ts` | Manages promotion usage reservation/confirm/release. | Order currently redeems promotions on `Order.confirm` and releases them on cancel; interaction with payment expiry/confirmation must be carefully aligned. |

---

## 7. Architectural Inconsistencies & Technical Risks Discovered

### Confirmed

1. **No General Domain-Event Bus or Transactional Outbox:** `Order`, `Pricing`, `Promotion`, etc. collect in-memory events via `pullDomainEvents()`, but handlers only log them. `OutboundEmailMessage` is strictly an encrypted email delivery table. Cross-context coordination (e.g., Branch rejection → RefundRequest) cannot rely on implicit in-memory event handlers.
2. **Order Lifecycle Has Zero Payment Awareness:** `OrderStatus` has `PENDING → CONFIRMED → PREPARING → READY → COMPLETED` or `CANCELLED`. There is no `paymentStatus`, no guard stopping a Branch from confirming an unpaid online order (if online payment is required), and no hook creating a RefundRequest when staff cancels/rejects a paid order.
3. **Cancel-by-Staff Reuses `Order.cancelByStaff` for Both Rejection and Post-Confirmation Cancellation:** `CancelOrderByStaffHandler` allows cancelling `PENDING`, `CONFIRMED`, `PREPARING`, and `READY`. There is no separate `rejectOrder` command or status today.
4. **Pricing Quote Lacks Gateway Fee Support:** `PriceQuote` and `OrderPricingBreakdown` reconcile `finalTotal = discountedItemsSubtotal + chargesTotal + taxAmount`. Adding a gateway fee directly into `OrderPricingBreakdown` would change Order's existing financial invariant and Pricing's policy contract.
5. **Duplicated Money Value Objects:** `OrderMoney`, `pricing/Money`, and `promotion/MonetaryAmount` are separate per-context classes.
6. **Prisma `BigInt` Overflow Boundary:** All contexts convert `BigInt` ↔ JS `number` bounded by `Number.MAX_SAFE_INTEGER` (9 × 10¹⁵ Toman, far above realistic payments, yet must be strictly checked on every read/write and sum).
7. **Logger Redaction Gap:** `src/app.module.ts` redacts passwords/tokens/cookies, but does not yet redact payment credentials, API keys, merchant IDs, or signature headers (e.g., `x-signature`, `merchantId`, `apiKey`, `secret`).
8. **Promotion Reservation TTL vs. Payment Timeout Risk:** `ORDER_PROMOTION_RESERVATION_TTL_SECONDS` defaults to `900` (15 minutes), and `PromotionUsageExpirationProcessor` expires reserved usages automatically. If a Payment completes after promotion reservations expire, Order confirmation could fail unless the payment/order workflow handles late settlement explicitly!
9. **Mixed Transaction Abstractions Across Older vs. Newer Contexts:** Older contexts use bespoke UoWs; newer contexts (`Order`, `Cart`, `OutboundEmail`) use shared `TRANSACTION_RUNNER`.

### Open Questions

- **OQ-1:** Does `Order.confirm` require verified payment (`paymentStatus === PAID`), or can online payment happen independently / before confirmation? (Must check Stage 2 payment docs.)
- **OQ-2:** Should `Order.cancelByStaff` on a paid order be treated as "Branch rejection of an already-paid Order" that atomically creates a RefundRequest, and is it restricted to `PENDING` or any cancellable paid status (`PENDING`/`CONFIRMED`/`PREPARING`/`READY`)?
- **OQ-3:** Should `Payment` introduce a new `paymentStatus` field on `Order` (e.g., `UNPAID`, `PAYMENT_PENDING`, `PAID`, `PARTIALLY_REFUNDED`, `REFUNDED`), or modify `OrderStatus`?
- **OQ-4:** Exact refund amount policy on Branch rejection (full vs. partial), global payment timeout duration & effect on existing attempts, and gateway fee calculation/basis/legality — explicitly open per mission scope.
- **OQ-5:** Should `Branch` rejection → `RefundRequest` creation run atomically via a cross-context contract accepting `TransactionContext` (avoiding circular module imports by exporting a narrow contract or using an orchestration/outbox pattern)? Note: check NestJS module dependency graph (`OrderModule` imports many modules; if `OrderModule` imports `PaymentModule` and `PaymentModule` imports `OrderModule`, we must avoid a circular runtime dependency — e.g. via `forwardRef`, an exported contract bridge, or an event/outbox table!).

---

## 8. Key Evidence File Index

- Root & Config: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `.oxlintrc.json`, `compose.yaml`, `prisma.config.ts`, `prisma/schema.prisma`, `src/app.module.ts`, `src/app.create.ts`, `src/config/env.schema.ts`, `src/config/rate-limit.policies.ts`
- Shared Infrastructure: `src/shared/shared.module.ts`, `src/shared/application/ports/transaction-runner.port.ts`, `src/prisma/transaction/prisma-transaction-runner.ts`, `src/prisma/transaction/prisma-transaction-context.ts`, `src/prisma/prisma.module.ts`, `src/prisma/errors/prisma-error-translator.ts`, `src/shared/application/ports/clock.port.ts`, `src/shared/application/ports/logger.port.ts`, `src/shared/application/ports/secure-token-factory.port.ts`, `src/shared/application/ports/recurring-job-scheduler.port.ts`, `src/shared/domain/entities/entity.ts`, `src/shared/domain/value-objects/unique-id.vo.ts`, `src/shared/domain/errors/domain-error.ts`, `src/shared/errors/app-error.ts`, `src/shared/presentation/http/http-error-mapper.ts`
- Order: `prisma/models/order.prisma`, `src/contexts/order/order.module.ts`, `src/contexts/order/domain/types/order-status.type.ts`, `src/contexts/order/domain/entities/order.entity.ts`, `src/contexts/order/domain/events/order-domain-events.ts`, `src/contexts/order/domain/value-objects/order-money.vo.ts`, `src/contexts/order/domain/value-objects/order-pricing-breakdown.vo.ts`, `src/contexts/order/application/ports/order.repository.port.ts`, `src/contexts/order/application/ports/order-read.repository.port.ts`, `src/contexts/order/application/ports/order-pricing.port.ts`, `src/contexts/order/application/commands/place-order-from-cart/place-order-from-cart.handler.ts`, `src/contexts/order/application/commands/confirm-order/confirm-order.handler.ts`, `src/contexts/order/application/commands/cancel-order-by-staff/cancel-order-by-staff.handler.ts`, `src/contexts/order/application/commands/cancel-order-by-customer/cancel-order-by-customer.handler.ts`, `src/contexts/order/application/commands/order-lifecycle.helper.ts`, `src/contexts/order/infrastructure/persistence/prisma-order.repository.ts`, `src/contexts/order/infrastructure/persistence/prisma-order-unique-constraint.util.ts`, `src/contexts/order/infrastructure/authorization/access-control-order-authorization.adapter.ts`, `src/contexts/order/presentation/http/controllers/customer-orders.controller.ts`, `src/contexts/order/presentation/http/controllers/branch-orders.controller.ts`, `docs/architecture/order/IMPLEMENTATION-STATUS.md`
- Pricing & Promotion: `prisma/models/pricing.prisma`, `src/contexts/pricing/pricing.module.ts`, `src/contexts/pricing/contracts/pricing-quote.contract.ts`, `src/contexts/pricing/domain/value-objects/money.vo.ts`, `src/contexts/pricing/application/services/pricing-compensation-recovery.service.ts`, `src/contexts/pricing/infrastructure/jobs/pricing-compensation-recovery.scheduler.ts`, `src/contexts/pricing/infrastructure/jobs/pricing-compensation-recovery.processor.ts`, `src/contexts/promotion/contracts/promotion-usage.contract.ts`, `src/contexts/promotion/infrastructure/persistence/prisma-promotion-transaction.runner.ts`, `src/contexts/promotion/infrastructure/jobs/promotion-usage-expiration.scheduler.ts`, `src/contexts/promotion/infrastructure/jobs/promotion-usage-expiration.processor.ts`, `src/contexts/promotion/domain/value-objects/monetary-amount.vo.ts`
- Access Control, Org, Identity, Cart, Outbound Email: `src/contexts/access-control/contracts/authorization.contract.ts`, `src/contexts/access-control/contracts/permission-codes.contract.ts`, `src/contexts/access-control/domain/permissions/permission-catalog.ts`, `src/contexts/access-control/domain/roles/system-role-catalog.ts`, `src/contexts/access-control/application/ports/access-control-unit-of-work.port.ts`, `src/contexts/access-control/infrastructure/persistence/prisma-access-control.unit-of-work.ts`, `prisma/seed/access-control-seed.ts`, `src/contexts/organization-management/contracts/organization-branch-lookup.contract.ts`, `src/contexts/organization-management/application/ports/organization-management-unit-of-work.port.ts`, `src/contexts/identity-access/contracts/user-lookup.contract.ts`, `src/contexts/identity-access/presentation/http/auth/guards/authentication.guard.ts`, `src/contexts/identity-access/presentation/http/auth/decorators/auth.decorator.ts`, `src/contexts/cart/contracts/cart-checkout.contract.ts`, `prisma/models/outbound-email.prisma`, `src/contexts/outbound-email/contracts/outbound-email-enqueue.contract.ts`, `src/contexts/outbound-email/contracts/outbound-email-template-catalog.ts`, `src/contexts/outbound-email/infrastructure/queue/outbound-email-reconciler.ts`
- Test Configs: `vitest.config.ts`, `vitest.config.integration.ts`, `vitest.config.e2e.ts`
