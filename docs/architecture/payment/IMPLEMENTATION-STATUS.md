# Payment Bounded Context — Implementation Plan & Readiness Checklist

**Project:** Tarkhineh  
**Context:** `src/contexts/payment`  
**Document type:** Pre-implementation execution plan for an AI coding agent  
**Status:** NOT STARTED — this file is a plan, not a post-implementation report  
**Version:** 0.2-decisions (2026-12-30)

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

Current overall status: **NOT_STARTED**.

## 2. Planning assumptions

The following product requirements are accepted:

- Multiple gateway providers are supported.
- Both customer-selected and automatic gateway routing are supported.
- Gateway routing is configurable at Organization and Branch levels; Branch mode is `INHERIT` or `OVERRIDE`.
- Merchant Accounts are centrally Organization-owned in V1. Branch routing policies reference eligible Organization-owned accounts; Branches do not own separate merchant credentials.
- V1 funding is Wallet-first, then the remaining amount through one online gateway. No cash, pay-on-delivery, offline, installment, or arbitrary multi-method tender is in scope.
- Order is paid only after the full payable amount has settled across Wallet and online gateway sources.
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
- The actual Wallet contract and its reservation/capture/release behavior.
- Whether an Order rejection after full settlement creates a refund request automatically or follows another Order-owned workflow; any refund still requires the accepted Organization-manager approval.
- Provider denomination conversion and provider-specific refund/callback capabilities.
- Exact global payment timeout value and how configuration changes affect existing payments.
- Refund allocation across original Wallet and Gateway funding sources.
- Health-routing thresholds/ordering and exact fee formula/base.
- Production provisioning/rotation process for environment-variable credentials.

Until provider and cross-context contracts are verified, implement provider-neutral Domain/Application contracts and a Fake Gateway; do not claim real bank integration.

## 3. Phase 0 — Repository and integration audit

**Status:** NOT_STARTED

### Tasks

- [ ] Inspect repository package manager, scripts, TypeScript configuration and lint/test conventions.
- [ ] Inspect one representative context's Module, controller, command/query handlers, ports, Unit of Work, Prisma repository, mapper, DTOs, errors and tests.
- [ ] Inspect `Order` lifecycle and identify the exact payable state(s).
- [ ] Inspect Order's Price Quote/pricing snapshot fields and identify authoritative payable amount/currency, including how customer-borne gateway fees are represented.
- [ ] Inspect the Wallet bounded context (or current Wallet owner) and identify balance, ledger, reserve/hold, capture/debit, release, credit/refund and idempotency contracts.
- [ ] Inspect how Payment can coordinate Wallet reservation with online gateway success/failure without cross-context database writes.
- [ ] Inspect Order's current integration patterns and whether an Outbox/Inbox abstraction already exists.
- [ ] Inspect OrganizationManagement read contracts for Organization/Branch existence and ownership.
- [ ] Inspect AccessControl permission conventions for Organization and Branch resources.
- [ ] Inspect shared `Clock`, `LoggerPort`, error mapping, transaction retry and secret/config conventions.
- [ ] Inspect current Prisma schema split and migration commands.
- [ ] Record actual findings and file paths below before implementation.

### Audit findings (fill in)

| Area                          | Actual repository contract/file | Notes |
| ----------------------------- | ------------------------------- | ----- |
| Order payable snapshot         | TBD                             |       |
| Order payment lifecycle        | TBD                             |       |
| Pricing quote and fee fields   | TBD                             |       |
| Wallet balance/ledger contract | TBD                             |       |
| Wallet reserve/capture/release  | TBD                             |       |
| Outbox/inbox                   | TBD                             |       |
| Organization/Branch read port  | TBD                             |       |
| Authorization                  | TBD                             |       |
| Unit of Work pattern           | TBD                             |       |
| Environment-variable resolver  | TBD                             |       |
| Prisma migration convention    | TBD                             |       |

### Exit criteria

- Agent can describe the actual Order-to-Payment integration without assumptions.
- All OPEN decisions that block schema/application contracts are listed explicitly.
- No implementation changes have been made based on guessed APIs.

## 4. Phase 1 — Finalize Domain language and decisions

**Status:** NOT_STARTED

### Tasks

- [ ] Confirm the Payment obligation model: one payable obligation per Order, funded only by Wallet first and the online remainder; do not introduce other tender types.
- [ ] Confirm the Wallet allocation/reservation model against the actual Wallet contract.
- [ ] Confirm Toman denomination with Order and Pricing.
- [ ] Confirm proposed Payment, PaymentAttempt, Refund, MerchantAccount and PaymentRoutingPolicy aggregate boundaries.
- [ ] Confirm status enums and legal transitions.
- [ ] Confirm behavior of unknown payment and refund outcomes.
- [ ] Confirm Organization/Branch account eligibility and Branch INHERIT/OVERRIDE semantics.
- [ ] Confirm priority ordering and customer-choice eligibility.
- [ ] Update `ARCHITECTURAL-DECISIONS.md` with approved ADR statuses.

### Exit criteria

- Every domain invariant is explicit.
- No contradictory state names or ownership rules remain.
- OPEN decisions affecting schema are either resolved or deliberately postponed with a safe abstraction.

## 5. Phase 2 — Domain implementation

**Status:** NOT_STARTED

### Tasks

- [ ] Implement Money/amount Value Object with safe integer semantics and explicit currency/unit.
- [ ] Implement Payment aggregate and lifecycle methods, with success requiring full settlement.
- [ ] Model the Wallet allocation and online remainder explicitly (for example, a Payment funding-allocation entity/value object); keep Wallet ledger ownership in the Wallet context.
- [ ] Implement PaymentAttempt entity and lifecycle methods for the online gateway remainder only.
- [ ] Implement Refund aggregate and refund-capacity invariants.
- [ ] Implement MerchantAccount aggregate and ownership invariants.
- [ ] Implement PaymentRoutingPolicy and routing entry rules.
- [ ] Implement gateway selection Value Objects/types.
- [ ] Implement Domain policies for transitions, routing eligibility and refunds.
- [ ] Implement domain errors and error codes consistent with repository convention.
- [ ] Add domain unit tests for all invariants and invalid transitions.

### Exit criteria

- Domain has no NestJS, Prisma, HTTP, provider SDK or secret-store imports.
- Entity state cannot be mutated outside valid Domain methods.
- All stated invariants have tests.

## 6. Phase 3 — Application contracts and use cases

**Status:** NOT_STARTED

### Tasks

- [ ] Define Payment-owned ports for repositories, Unit of Work, Gateway Registry, environment-variable secret resolver, Order payment read, Wallet reserve/capture/release integration, event publisher and clock/logger as appropriate.
- [ ] Define provider-neutral gateway input/result contracts for the remaining online amount (never the full Order amount when Wallet contributes).
- [ ] Define normalized provider outcomes, including definitive failure vs unknown.
- [ ] Implement effective routing resolution for Organization INHERIT and Branch OVERRIDE using Organization-owned Merchant Accounts only.
- [ ] Implement safe available-gateway query.
- [ ] Implement customer-choice validation and automatic routing using both priority and health signals; thresholds/ordering must be documented rather than guessed.
- [ ] Implement automatic fallback and customer reselection only after a definitive non-settlement result; never reroute an UNKNOWN attempt.
- [ ] Implement Wallet-first allocation and the remaining-online-amount calculation from trusted server-side Wallet and Order contracts.
- [ ] Implement payment initiation orchestration with idempotency.
- [ ] Implement callback/verification orchestration.
- [ ] Implement full/partial refund request orchestration with mandatory Organization-manager approval before money movement.
- [ ] Preserve the original Wallet/Gateway settlement split; block refund execution until the source-allocation policy is approved.
- [ ] Implement reconciliation use case/service.
- [ ] Add application unit tests with fake repositories and fake gateway.

### Exit criteria

- Application does not import provider SDKs or call Prisma directly.
- Client-supplied amount is never authoritative.
- Gateway selection is deterministic and revalidated.
- Remote calls occur outside database transactions.
- Unknown outcome behavior is tested.

## 7. Phase 4 — Persistence and concurrency

**Status:** NOT_STARTED

### Tasks

- [ ] Design Prisma models after Phase 0/1 audit and decision approval.
- [ ] Add Payment, PaymentAttempt, Organization-owned MerchantAccount, routing, Refund, Wallet allocation/reference and inbox/outbox models as required.
- [ ] Persist the source-level settled amounts/references needed to reconcile and refund the Wallet and online portions independently; do not duplicate the Wallet ledger.
- [ ] Add database constraints, unique indexes, tenant indexes and version columns.
- [ ] Implement persistence mappers.
- [ ] Implement repositories and transaction-bound repositories.
- [ ] Implement Payment Unit of Work following repository patterns.
- [ ] Implement idempotency persistence and request fingerprint conflict detection.
- [ ] Implement provider event/callback deduplication.
- [ ] Add transaction rollback and concurrency tests.
- [ ] Create and validate Prisma migration using project conventions.

### Exit criteria

- Duplicate requests cannot create duplicate payments/refunds.
- Concurrent callbacks cannot settle the same attempt twice.
- Unknown attempts/refunds reserve capacity safely.
- Local state and outbox event are committed atomically where required.

## 8. Phase 5 — Provider abstraction and Fake Gateway

**Status:** NOT_STARTED

### Tasks

- [ ] Implement Gateway Registry.
- [ ] Implement Fake Gateway adapter implementing the provider-neutral port.
- [ ] Implement deterministic fake outcomes: success, definitive failure, timeout/unknown, pending, verify mismatch and refund outcomes.
- [ ] Implement secret resolver abstraction backed by environment variables for V1, plus a safe test implementation. Store only logical variable references, never values.
- [ ] Add adapter contract tests.
- [ ] Demonstrate that Payment use cases work without a real provider SDK.

### Exit criteria

- The full Payment lifecycle can be tested without real bank credentials.
- Provider-specific data does not leak into Domain/Application.
- Unknown outcomes and duplicate notifications can be simulated.

## 9. Phase 6 — HTTP presentation and authorization

**Status:** NOT_STARTED

### Tasks

- [ ] Design routes based on current Tarkhineh HTTP conventions.
- [ ] Implement request/response DTOs with strict validation and `forbidNonWhitelisted` convention where used.
- [ ] Implement customer payment initiation and safe payment read endpoints.
- [ ] Implement available gateway options endpoint.
- [ ] Implement provider callback/webhook endpoints without relying on end-user bearer auth, while enforcing provider verification controls.
- [ ] Implement administrative Merchant Account and routing configuration endpoints.
- [ ] Add Organization/Branch authorization for every administrative operation.
- [ ] Ensure Branch actors cannot view/manage another Branch's account or Organization-owned configuration without appropriate permissions.
- [ ] Add HTTP/controller tests.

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

**Status:** NOT_STARTED

### Tasks

- [ ] Implement bounded, retry-safe reconciliation for unknown attempts and refunds.
- [ ] Use provider inquiry where supported; define manual review path where not supported.
- [ ] Implement durable Payment integration events using repository-standard Outbox.
- [ ] Implement idempotent Order-side consumption or agreed application integration.
- [ ] Confirm exact Order state transition after full settlement (Wallet plus online amount equals the payable total).
- [ ] Ensure partial Wallet funding/reservation or online-only success cannot incorrectly imply full payment or branch acceptance.
- [ ] Confirm global platform timeout value and behavior for already-created payments.
- [ ] Add metrics and operational alerts for unknown outcomes and reconciliation backlog.
- [ ] Test process failure between local DB commit and provider request/result persistence.
- [ ] Test event redelivery and consumer idempotency.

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

- [ ] Multi-provider architecture; one new adapter does not require Domain/Application rewrites.
- [ ] Merchant Accounts are Organization-owned in V1; Branch routing policies can inherit/override and reference only eligible Organization-owned accounts.
- [ ] Customer choice and automatic routing both work.
- [ ] Automatic routing considers configured priority and gateway health; automatic fallback and customer reselection are supported only after definitive non-settlement.
- [ ] Payment amount is loaded from trusted Order/Quote data and uses integer Toman.
- [ ] Available Wallet funds are applied first; only the remaining amount is sent to one online gateway.
- [ ] Wallet-only settlement works when Wallet covers the full payable amount; no gateway attempt is created in that case.
- [ ] Payment/Order are not marked paid until the entire payable amount is settled.
- [ ] PaymentAttempt preserves each attempt and selected provider/account.
- [ ] Callback is not treated as payment proof without verification.
- [ ] Idempotent create, callback, verify, webhook and refund paths.
- [ ] Unknown outcomes do not trigger blind failover or unsafe retry.
- [ ] Payment and Order state machines remain independent.
- [ ] Full and partial refunds require Organization-manager approval and cannot exceed settled funds, including concurrent pending/unknown refunds.
- [ ] Refunds preserve the original Wallet/Gateway source split; exact refund allocation policy is documented before execution.
- [ ] Gateway fees are customer-borne, transparent before authorization, and validated against provider/legal constraints.
- [ ] The global platform payment timeout is enforced.
- [ ] Environment-variable secret resolution is used without exposing or persisting secret values.
- [ ] Secrets and cardholder-sensitive data are protected.
- [ ] Durable integration events and reconciliation are tested.
- [ ] Database migration and automated test suites pass.

## 14. Agent progress log

The agent must append dated entries as work proceeds. Each entry should state files changed, decisions made, tests run, results, unresolved issues and next phase.

| Date        | Phase   | Status      | Evidence / notes                   |
| ----------- | ------- | ----------- | ---------------------------------- |
| Not started | Phase 0 | NOT_STARTED | No repository audit performed yet. |

## 15. Rules for changing scope

- Wallet-first plus the remaining online gateway amount is explicitly IN SCOPE for V1. This is the only supported combined-funding pattern.
- Do not add cash, pay-on-delivery, offline methods, installments, arbitrary split tender, subscriptions, recurring billing, or settlement accounting to V1 without explicit approval.
- Do not implement speculative provider features without official documentation and capability confirmation.
- Do not replace an existing repository pattern solely for stylistic preference.
- Do not mark a task DONE without tests and evidence.
- If an OPEN decision blocks safe implementation, stop that subtask and report the exact decision required; continue independent work where possible.
