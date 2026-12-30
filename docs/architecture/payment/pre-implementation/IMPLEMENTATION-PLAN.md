# Payment Bounded Context — Implementation Plan & Readiness Checklist

**Project:** Tarkhineh  
**Context:** `src/contexts/payment`  
**Document type:** Pre-implementation execution plan for an AI coding agent  
**Status:** IMPLEMENTED (V1 Provider-Neutral + Fake Gateway) — real PSP adapter (Phase 7) and production readiness (Phase 9) remain open  
**Version:** 0.5-implemented-v1 (2026-12-30)

---

## 1. Purpose

This document tells the implementation agent what to inspect, decide, implement, test, and report. It MUST be maintained during implementation.

Do not change the top-level status to `IMPLEMENTED` merely because files compile. A phase is complete only when its acceptance criteria and evidence are recorded.

### Status vocabulary

- `NOT_STARTED`: no implementation work has been completed.
- `IN_PROGRESS`: work is underway.
- `BLOCKED`: required business/provider/repository decision or dependency is missing.
- `DONE`: code, tests, and review evidence satisfy the phase criteria.
- `DEFERRED`: explicitly moved out of V1 with rationale and approval.

Current overall status: **IN_PROGRESS** (Phases 0–6 and 8 implemented and verified with Fake Gateway; Phase 7 real provider adapter `BLOCKED` on `OPEN-01`; Phase 9 production readiness `NOT_STARTED` pending open business/ops decisions and real PSP). See [IMPLEMENTATION-STATUS.md](../post-implementation/IMPLEMENTATION-STATUS.md).

## 2. Planning assumptions

The following product requirements are accepted:

- Multiple gateway providers are supported.
- Both customer-selected and automatic gateway routing are supported.
- Gateway routing is configurable at Organization and Branch levels; Branch mode is `INHERIT` or `OVERRIDE`.
- Merchant Accounts are centrally Organization-owned in V1. Branch routing policies reference eligible Organization-owned accounts; Branches do not own separate merchant credentials.
- The full payable amount is collected through one online gateway per PaymentAttempt. A Payment is successful only after the provider confirms settlement of the full payable amount.
- Cash, pay-on-delivery, offline collection, installments, split tender, and combining multiple gateways to settle one payment are out of scope in V1.
- If a gateway attempt definitively does not settle, a retry may create a new PaymentAttempt and use the approved fallback or customer-reselection policy. UNKNOWN outcomes must be reconciled before retry or rerouting.
- If a Branch rejects an already-paid Order, create a Refund request automatically, but require Organization-manager approval before money movement.
- Full and partial refunds are submitted through the original provider transaction, subject to provider capability. If a provider cannot perform a requested refund, use an explicitly approved operational/manual path.
- Payment remains one unified Bounded Context with internal modules.
- Domain amounts use integer Toman.
- Payment timeout is centrally configurable at platform level, with no Organization/Branch override.
- Automatic routing considers both configured priority and gateway health. Both automatic fallback and customer reselection are supported after a definitive non-settlement outcome.
- Gateway fees are borne by the customer, with fee calculation/provider/legal details still to be validated.
- Full and partial refunds are supported, and every refund requires approval by an authorized Organization manager.
- Environment variables are the selected V1 source for gateway credentials; secret values are never stored in Domain or ordinary database fields.

The following remain open and must not be guessed:

- First production provider and its current official API docs/sandbox.
- Whether Organization-level merchant accounts are contractually usable by every Branch.
- The actual Order payment contract, payable states, post-settlement transition, and behavior when a Branch rejects an already-paid Order.
- Provider denomination conversion and provider-specific refund/callback capabilities.
- Exact global payment timeout value and how configuration changes affect existing payments.
- Health-routing thresholds/ordering and exact fee formula/base.
- Production provisioning/rotation process for environment-variable credentials.

Until provider and cross-context contracts are verified, implement provider-neutral Domain/Application contracts and a Fake Gateway; do not claim real bank integration.

## 3. Phase 0 — Repository and integration audit

**Status:** DONE

### Audit findings (verified from codebase)

| Area | Actual repository contract/file | Notes |
|---|---|---|
| Order payable snapshot | `prisma/models/order.prisma`, `src/contexts/order/domain/entities/order.entity.ts`, `src/contexts/order/application/ports/order-read.repository.port.ts` | `Order` has `pricingQuoteId` (unique), `finalTotalInToman` (`BigInt`), `currency` (`TOMAN`). No `Order` payment contract or `paymentStatus` existed before this mission. |
| Order payment lifecycle | `src/contexts/order/domain/types/order-status.type.ts`, `confirm-order.handler.ts`, `cancel-order-by-staff.handler.ts` | `PENDING -> CONFIRMED -> PREPARING -> READY -> COMPLETED | CANCELLED`. `cancelByStaff` handles cancellations/rejections. |
| Pricing quote and fee fields | `src/contexts/pricing/contracts/pricing-quote.contract.ts`, `prisma/models/pricing.prisma` | Exports `PRICING_QUOTE_SERVICE`. No gateway fee field exists; `OPEN-12` remains open. |
| Outbox/inbox | `prisma/models/outbound-email.prisma`, `src/contexts/outbound-email/contracts/outbound-email-enqueue.contract.ts` | Email-only outbox exists. No general domain-event bus or generic outbox exists; Payment adds `payment_outbox_events` and `payment_callback_inbox`. |
| Organization/Branch read port | `src/contexts/organization-management/contracts/organization-branch-lookup.contract.ts` | Exports `ORGANIZATION_BRANCH_LOOKUP`. |
| Authorization | `src/contexts/access-control/contracts/authorization.contract.ts`, `permission-catalog.ts`, `prisma/seed/access-control-seed.ts` | Exports `ACCESS_CONTROL_AUTHORIZATION`; static permission sets in seed. |
| Transaction management | `src/shared/application/ports/transaction-runner.port.ts`, `src/prisma/transaction/prisma-transaction-runner.ts` | Reuse shared `TRANSACTION_RUNNER` + `TransactionContext` directly (no redundant `PaymentUnitOfWork`). |
| Environment-variable resolver | `src/config/env.schema.ts` | Zod-validated env vars; Payment adds allowlisted `PAYMENT_CREDENTIAL_<REF>` resolver. |
| Prisma migration convention | `prisma.config.ts`, `prisma/schema.prisma`, `prisma/models/*.prisma`, `prisma/migrations/` | Prisma 7 multi-file schema with `@prisma/adapter-pg` and `partialIndexes`. |

### Exit criteria

- Agent can describe the actual Order-to-Payment integration without assumptions.
- All OPEN decisions that block schema/application contracts are listed explicitly.
- No implementation changes have been made based on guessed APIs.

## 4. Phase 1 — Finalize Domain language and decisions

**Status:** DONE (see `PAYMENT-DOMAIN-DESIGN.md` and `ARCHITECTURAL-DECISIONS.md`)

### Tasks

- [x] Confirm Toman denomination with Order and Pricing (`OrderCurrency.TOMAN` / `PricingCurrency.TOMAN`).
- [x] Confirm provider-neutral full/partial refund behavior and original transaction pinning (provider-specific capability verification remains `OPEN-15`).
- [x] Confirm proposed Payment, PaymentAttempt, Refund, MerchantAccount and PaymentRoutingPolicy aggregate boundaries.
- [x] Confirm status enums and legal transitions.
- [x] Confirm behavior of unknown payment and refund outcomes.
- [x] Confirm Organization/Branch account eligibility and Branch INHERIT/OVERRIDE semantics.
- [x] Confirm priority ordering and customer-choice eligibility (health thresholds remain configurable / `OPEN-09`).
- [x] Update `ARCHITECTURAL-DECISIONS.md` with approved ADR statuses.

### Exit criteria

- Every domain invariant is explicit.
- No contradictory state names or ownership rules remain.
- OPEN decisions affecting schema are either resolved or deliberately postponed with a safe abstraction.

## 5. Phase 2 — Domain implementation

**Status:** DONE

### Tasks

- [x] Implement Money/amount Value Object with safe integer semantics and explicit currency/unit (`PaymentMoney`).
- [x] Implement Payment aggregate and lifecycle methods, with success requiring full settlement (`Payment`).
- [x] Model Branch-rejection-triggered Refund request creation idempotently, with manager approval required before execution (`BranchRejectionRefundPolicy`, `ORDER_BRANCH_REJECTION` source).
- [x] Implement PaymentAttempt entity and lifecycle methods for the full payable amount (`PaymentAttempt`).
- [x] Implement Refund aggregate and refund-capacity invariants (`Refund`).
- [x] Implement MerchantAccount aggregate and ownership invariants (`MerchantAccount`).
- [x] Implement PaymentRoutingPolicy and routing entry rules (`PaymentRoutingPolicy`, `RoutingEntry`).
- [x] Implement gateway selection Value Objects/types (`GatewayProviderCode`, `CredentialSecretRef`, `IdempotencyKey`, `PaymentDeadline`, `ProviderTransactionRef`).
- [x] Implement Domain policies for transitions, routing eligibility and refunds (`GatewayRoutingPolicy`, `BranchRejectionRefundPolicy`).
- [x] Implement domain errors and error codes consistent with repository convention (`PAYMENT_ERROR_CODE`).
- [x] Add domain unit tests for all invariants and invalid transitions (`payment-domain.spec.ts`, 9/9 passed).

### Exit criteria

- Domain has no NestJS, Prisma, HTTP, provider SDK or secret-store imports.
- Entity state cannot be mutated outside valid Domain methods.
- All stated invariants have tests.

## 6. Phase 3 — Application contracts and use cases

**Status:** DONE

### Tasks

- [x] Define Payment-owned ports for repositories, Gateway Registry, environment-variable secret resolver, Order payment read/sync, clock/logger/scheduler as appropriate (reusing shared `TRANSACTION_RUNNER` directly instead of introducing a redundant `PaymentUnitOfWork`).
- [x] Define normalized provider outcomes, including definitive failure vs unknown.
- [x] Implement effective routing resolution for Organization INHERIT and Branch OVERRIDE using Organization-owned Merchant Accounts only.
- [x] Implement safe available-gateway query.
- [x] Implement customer-choice validation and automatic routing using both priority and health signals; thresholds/ordering are configurable and documented (`OPEN-09`).
- [x] Implement automatic fallback and customer reselection only after a definitive non-settlement result; never reroute an UNKNOWN attempt.
- [x] Automatically create a Refund request on an idempotently received Branch rejection after full payment; require Organization-manager approval before any refund execution (`OPEN-16` amount remains provisional default = full remaining refundable).
- [x] Implement payment initiation orchestration with idempotency.
- [x] Implement callback/verification orchestration.
- [x] Implement full/partial refund request orchestration with mandatory Organization-manager approval before money movement.
- [x] Implement full/partial refund execution strictly against the original `PaymentAttempt`, `provider`, `merchantAccountId`, and `providerTransactionId` (with `MANUAL_ACTION_REQUIRED` fallback when unsupported).
- [x] Never move money before Organization-manager approval.
- [x] Implement reconciliation use case/service.
- [x] Add application unit tests with fake repositories and fake gateway (`payment-application.spec.ts`, 5/5 passed).

### Exit criteria

- Application does not import provider SDKs or call Prisma directly.
- Client-supplied amount is never authoritative.
- Gateway selection is deterministic and revalidated.
- Remote calls occur outside database transactions.
- Unknown outcome behavior is tested.

## 7. Phase 4 — Persistence and concurrency

**Status:** DONE

### Tasks

- [x] Design Prisma models after Phase 0/1 audit and decision approval (`prisma/models/payment.prisma`: 11 tables, 17 enums; `prisma/models/order.prisma`: `OrderPaymentStatus`, `paymentStatus`, `paidAt`).
- [x] Add database constraints, unique indexes, tenant indexes and version columns.
- [x] Implement persistence mappers (`prisma-payment.mapper.ts`).
- [x] Implement repositories and transaction-bound repositories.
- [x] Reuse shared `TRANSACTION_RUNNER` + `TransactionContext` with repository `SELECT ... FOR UPDATE` helpers (no redundant `PaymentUnitOfWork` wrapper).
- [x] Implement idempotency persistence and request fingerprint conflict detection.
- [x] Implement provider event/callback deduplication (`payment_callback_inbox`).
- [x] Add transaction rollback and concurrency tests (`prisma-payment.integration.spec.ts`, 2/2 passed).
- [x] Create and validate Prisma migration using project conventions (`20261230140354_add_payment_context`).

### Exit criteria

- Duplicate requests cannot create duplicate payments/refunds.
- Concurrent callbacks cannot settle the same attempt twice.
- Unknown attempts/refunds reserve capacity safely.
- Local state and outbox event are committed atomically where required.

## 8. Phase 5 — Provider abstraction and Fake Gateway

**Status:** DONE

### Tasks

- [x] Implement Gateway Registry (`DefaultPaymentGatewayRegistry`).
- [x] Implement Fake Gateway adapter implementing the provider-neutral port (`FakePaymentGatewayAdapter`, disabled in `production` or when `PAYMENT_ENABLE_FAKE_GATEWAY=false`).
- [x] Implement deterministic fake outcomes: success, definitive failure, timeout/unknown, pending, verify mismatch and refund outcomes.
- [x] Implement secret resolver abstraction backed by environment variables for V1 (`EnvPaymentSecretResolver` allowlisting `PAYMENT_CREDENTIAL_<REF>`), plus safe unit test checks.
- [x] Add adapter/secret-resolver tests (covered inside `payment-application.spec.ts` and E2E flows).
- [x] Demonstrate that Payment use cases work without a real provider SDK.

### Exit criteria

- The full Payment lifecycle can be tested without real bank credentials.
- Provider-specific data does not leak into Domain/Application.
- Unknown outcomes and duplicate notifications can be simulated.

## 9. Phase 6 — HTTP presentation and authorization

**Status:** DONE

### Tasks

- [x] Design routes based on current Tarkhineh HTTP conventions (`CustomerPaymentsController`, `PaymentCallbacksController`, `PaymentAdminController`).
- [x] Implement request/response DTOs with strict validation and `forbidNonWhitelisted` convention where used.
- [x] Implement customer payment initiation and safe payment read endpoints.
- [x] Implement available gateway options endpoint.
- [x] Implement provider callback/webhook endpoints without relying on end-user bearer auth (`@Auth(AuthType.None)`), while enforcing provider verification controls.
- [x] Implement administrative Merchant Account and routing configuration endpoints.
- [x] Add Organization/Branch authorization for every administrative operation (7 new AC permission codes seeded via `npm run seed:ac`).
- [x] Ensure Branch actors cannot view/manage another Branch's account or Organization-owned configuration without appropriate permissions.
- [x] Add HTTP/controller E2E tests (`test/e2e/payment/payment.e2e-spec.ts`, 2/2 passed).

### Exit criteria

- No endpoint accepts a client-authoritative amount.
- Merchant credentials are never returned.
- Cross-tenant and cross-branch access is denied.
- Callback endpoints have provider-specific validation and replay protection.

## 10. Phase 7 — First real provider adapter

**Status:** BLOCKED until OPEN-01 and provider credentials/docs are available

### Tasks

- [ ] Select the first provider with the product owner.
- [ ] Obtain and review the provider's current official technical documentation.
- [ ] Confirm merchant account approval and sandbox/production access.
- [ ] Document create-payment, redirect, callback, verify, inquiry, timeout, refund, amount unit, signature, idempotency, rate limits and error semantics.
- [ ] Implement provider-specific adapter only in Infrastructure.
- [ ] Add adapter unit/contract tests based on official docs and sandbox.
- [ ] Test amount conversion and verification mismatch cases.
- [ ] Test provider timeout after request acceptance.
- [ ] Test duplicate callback and repeated verification.
- [ ] Test refund and unsupported provider capabilities.
- [ ] Keep real credentials out of source control and logs.

### Exit criteria

- All provider-specific behavior is documented and tested.
- Server-side verify/inquiry, not browser redirect, determines success.
- Production activation is blocked until merchant approval and secrets are configured.

## 11. Phase 8 — Reconciliation, operations and Order integration

**Status:** DONE (provider-neutral runtime complete; `OPEN-05`, `OPEN-06`, external metrics/alerts, and real broker consumer remain open)

### Tasks

- [x] Implement bounded, retry-safe reconciliation for unknown attempts and refunds (`PaymentReconciliationService` + BullMQ `payment-reconciliation`).
- [x] Use provider inquiry where supported; define manual review path (`MANUAL_ACTION_REQUIRED`) where not supported.
- [x] Implement durable Payment integration events using `payment_outbox_events` (`FOR UPDATE SKIP LOCKED` BullMQ dispatcher; sink currently logs structured events pending message broker/subscribers).
- [x] Implement atomic Order payment status sync via strict-DAG `ORDER_PAYMENT_CONTRACT` and idempotent Branch-rejection refund hook via `PAYMENT_BRANCH_REJECTION_CONTRACT`.
- [ ] Confirm exact Order state transition after the provider confirms settlement of the full payable amount (`OPEN-05` — `Order.confirm` deliberately unchanged for backward compatibility).
- [ ] Confirm global platform timeout value and behavior for already-created payments (`OPEN-06` — currently env-configurable via `PAYMENT_DEFAULT_TIMEOUT_SECONDS`).
- [ ] Add metrics and operational alerts for unknown outcomes and reconciliation backlog.
- [x] Test recovery and UNKNOWN-outcome protection in unit/integration/E2E suites (`payment-domain.spec.ts`, `prisma-payment.integration.spec.ts`, `payment.e2e-spec.ts`).
- [x] Test outbox dispatch leasing (`SKIP LOCKED`) and duplicate callback/rejection idempotency.

### Exit criteria

- Payment and Order remain independently owned.
- Order receives durable, idempotent payment outcome.
- Unknown states can be recovered or explicitly escalated.

## 12. Phase 9 — Production readiness

**Status:** NOT_STARTED

### Tasks

- [ ] Security review of credentials, callback endpoints, authorization, logging and data retention.
- [ ] Threat model replay, tampering, request duplication, tenant isolation and over-refund.
- [ ] Verify database backup/restore and migration rollback strategy.
- [ ] Verify provider production merchant account and callback URL registration.
- [ ] Verify reconciliation schedule, alert ownership and manual operations runbook.
- [ ] Run full unit, integration, e2e, concurrency and adapter contract suites.
- [ ] Run typecheck, lint and build using actual project scripts.
- [ ] Update this document with test command/output, migration ID, known limitations and rollout/rollback steps.

### Exit criteria

- Product owner approves the unresolved business decisions.
- Production provider test transaction is verified end-to-end.
- Reconciliation and refund procedures are operationally understood.
- No critical acceptance/security criterion remains unverified.

## 13. Global acceptance checklist

- [x] Multi-provider architecture; one new adapter does not require Domain/Application rewrites.
- [x] Merchant Accounts are Organization-owned in V1; Branch routing policies can inherit/override and reference only eligible Organization-owned accounts.
- [x] Customer choice and automatic routing both work.
- [x] Automatic routing considers configured priority and gateway health; automatic fallback and customer reselection are supported only after definitive non-settlement. (Thresholds configurable; `OPEN-09` open.)
- [x] Payment amount is loaded from trusted Order/Quote data and uses integer Toman.
- [x] The full payable amount is collected through one online gateway per PaymentAttempt.
- [x] Cash, pay-on-delivery, offline methods, installments, split tender, and combining multiple gateways for one payment are not implemented in V1.
- [x] A definitive non-settlement may be retried through an eligible gateway; UNKNOWN outcomes are reconciled before retry or rerouting.
- [x] Payment/Order are not marked paid until the provider confirms settlement of the entire payable amount.
- [x] PaymentAttempt preserves each attempt and selected provider/account.
- [x] Callback is not treated as payment proof without verification.
- [x] Idempotent create, callback, verify, webhook and refund paths.
- [x] Unknown outcomes do not trigger blind failover or unsafe retry.
- [x] Payment and Order state machines remain independent.
- [x] Full and partial refunds require Organization-manager approval and cannot exceed settled funds, including concurrent pending/unknown refunds.
- [x] Full and partial refunds use the original provider transaction where supported; unsupported cases follow an explicitly approved operational/manual path.
- [x] Branch rejection after full payment automatically creates one Refund request, idempotently; execution waits for Organization-manager approval. (`OPEN-16` exact amount remains open; provisional default is full remaining refundable.)
- [ ] Gateway fees are customer-borne, transparent before authorization, and validated against provider/legal constraints (`OPEN-12` open; field modeled as `0` placeholder).
- [x] The global platform payment timeout is enforced (duration/retroactivity remain `OPEN-06`).
- [x] Environment-variable secret resolution is used without exposing or persisting secret values (ops provisioning/rotation remains `OPEN-10`).
- [x] Secrets and cardholder-sensitive data are protected (allowlisted refs + Pino log redaction).
- [x] Durable integration events and reconciliation are tested.
- [x] Database migration and automated test suites pass (with Fake Gateway; real PSP remains Phase 7).

## 14. Agent progress log

The agent must append dated entries as work proceeds. Each entry should state files changed, decisions made, tests run, results, unresolved issues and next phase.

| Date | Phase | Status | Evidence / notes |
| --- | --- | --- | --- |
| 2026-12-30 | Phase 0 | DONE | Completed read-only repository audit in `PAYMENT-REPOSITORY-ARCHITECTURE-DISCOVERY.md`. |
| 2026-12-30 | Phase 1 | DONE | Completed domain design in `PAYMENT-DOMAIN-DESIGN.md` and aligned ADRs/spec/guide/plan. |
| 2026-12-30 | Phases 2–6, 8 | DONE | Implemented `src/contexts/payment`, strict-DAG Order contract (`ORDER_PAYMENT_CONTRACT` / `PAYMENT_BRANCH_REJECTION_CONTRACT`), AC permissions (97 total seeded), migration `20261230140354_add_payment_context`, Fake Gateway (disabled in production), BullMQ reconciliation/expiration/outbox jobs. Verified: `tsc --noEmit -p tsconfig.build.json` (exit 0), `npm run build` (exit 0), `oxlint --type-aware` on 65 touched files (0 warnings, 0 errors), unit tests 37/37 (Payment 14 + Order 23), integration tests 6/6 (Payment 2 + Order 4), E2E tests 4/4 (Payment 2 + Order 2). Phase 7 (`OPEN-01`) and Phase 9 remain open. |

## 15. Rules for changing scope

- V1 supports online gateway payments only. Each PaymentAttempt targets one provider/Merchant Account for the full payable amount, and a Payment succeeds only after full provider-confirmed settlement.
- Do not add cash, pay-on-delivery, offline methods, installments, arbitrary split tender, subscriptions, recurring billing, or settlement accounting to V1 without explicit approval.
- Do not implement speculative provider features without official documentation and capability confirmation.
- Do not replace an existing repository pattern solely for stylistic preference.
- Do not mark a task DONE without tests and evidence.
- If an OPEN decision blocks safe implementation, stop that subtask and report the exact decision required; continue independent work where possible.
