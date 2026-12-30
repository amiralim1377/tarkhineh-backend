# Payment Context — Implementation Guide

## 1. Purpose

This document defines the mandatory engineering principles, project discovery requirements, and implementation workflow for the Payment bounded context.

The objective is to implement Payment as a consistent extension of the existing Tarkhineh backend architecture.

Payment must follow the architectural conventions, shared infrastructure, coding standards, and integration patterns already established in the project.

**The existing project architecture is the source of truth for implementation conventions.**

The implementation agent must understand the existing system before making implementation decisions.

The agent must not independently introduce a new architecture, duplicate existing infrastructure, or replace established project mechanisms without a demonstrated technical and architectural justification.

---

## 2. Mandatory Project Discovery

Before writing or modifying any code, the implementation agent MUST inspect the existing project and develop a sufficient understanding of its architecture and implementation conventions.

This discovery must not be limited to the `src` directory.

### 2.1. Repository-Level Discovery

Inspect the relevant project-level files and configurations, including:

- `package.json` and available scripts.
- TypeScript configuration files.
- NestJS application configuration and bootstrap.
- Environment variable definitions and validation.
- Test runner configuration and test setup.
- Prisma schema and existing database migrations.
- Existing architecture and engineering documentation.
- Relevant development and operational configuration.

Understand how the project is built, tested, configured, and executed.

### 2.2. Application Architecture Discovery

Inspect the application structure, including:

- Existing bounded contexts and their responsibilities.
- Domain, Application, Infrastructure, and Presentation layers.
- Command and Query handling conventions.
- Dependency injection and NestJS module registration.
- Application-level ports and infrastructure adapters.
- Contracts exposed by bounded contexts.
- Domain entities, Value Objects, policies, and domain services.
- Repository and persistence mapping conventions.
- Error handling and validation mechanisms.
- Read models and query handling patterns.
- Domain Event definitions and their handling mechanisms.
- Background jobs, scheduled tasks, and queue processing.

Do not assume every bounded context follows an identical internal folder structure.

Some contexts may have specialized components or different implementation details. Inspect representative implementations and follow the conventions appropriate to the relevant capability.

### 2.3. Shared Infrastructure Discovery

Pay particular attention to the following shared project components:

| Concern | Existing project location |
|---|---|
| Prisma infrastructure | `src/prisma/` |
| Shared application ports | `src/shared/application/ports/` |
| Shared domain abstractions | `src/shared/domain/` |
| Shared infrastructure adapters | `src/shared/infrastructure/` |
| Shared HTTP infrastructure | `src/shared/presentation/http/` |
| Queue infrastructure | `src/queue/` |
| Environment configuration | `src/config/` |
| Application module registration | `src/app.module.ts` |

Inspect the actual implementations, not just their filenames or interfaces.

Determine which capabilities are reusable by Payment and how they are expected to be used.

### 2.4. Discovery Deliverable

Before implementation begins, produce a concise Project Discovery Report containing:

1. A summary of the existing project architecture.
2. Relevant bounded contexts and their responsibilities.
3. Existing shared infrastructure that Payment must reuse.
4. Representative source files demonstrating established patterns.
5. Existing integration mechanisms and contracts relevant to Payment.
6. Testing and quality-assurance conventions.
7. Identified architectural gaps and unresolved dependencies.
8. Any conflicts between Payment requirements and the existing project architecture.

Each important finding must be supported by actual source file references.

Do not claim that a capability exists merely because a similarly named file or interface exists.

---

## 3. Reuse Existing Infrastructure

Before implementing any infrastructure, abstraction, or cross-cutting capability, search the project for an existing implementation.

Follow this priority:

1. Reuse an existing suitable implementation.
2. Extend an existing implementation when necessary.
3. Introduce a new implementation only when reuse or extension is technically insufficient.

The following capabilities require particular attention.

### 3.1. Transaction Management

The project already provides shared transaction infrastructure:

- `src/shared/application/ports/transaction-runner.port.ts`
- `src/prisma/transaction/prisma-transaction-runner.ts`
- `src/prisma/transaction/prisma-transaction-context.ts`

Additionally, some bounded contexts define their own Unit of Work ports and infrastructure implementations.

Examples include:

- Access Control:
  - `access-control-unit-of-work.port.ts`
  - `prisma-access-control.unit-of-work.ts`
- Cart:
  - `cart-unit-of-work.port.ts`
  - `prisma-cart.unit-of-work.ts`
- Organization Management:
  - Context-specific Unit of Work ports and Prisma implementations.
- Promotion:
  - `promotion-unit-of-work.port.ts`
  - `prisma-promotion-transaction.runner.ts`

These implementations must be inspected before designing Payment transaction boundaries.

The implementation agent MUST:

1. Inspect the shared TransactionRunner port and implementation.
2. Understand how transaction execution is initiated and propagated.
3. Inspect the transaction context and its purpose.
4. Study how existing repositories participate in transactions.
5. Study existing context-specific Unit of Work implementations.
6. Determine which existing pattern is appropriate for each Payment operation.
7. Preserve the established transaction and dependency-injection conventions.

**Important architectural distinction:**

The shared TransactionRunner and a bounded-context-specific Unit of Work are not automatically interchangeable.

Use the shared transaction infrastructure as the underlying mechanism.

For Payment specifically, the repository audit confirmed that reusing shared `TRANSACTION_RUNNER` + `TransactionContext` directly (with `SELECT ... FOR UPDATE` row-locking helpers in Prisma repositories) matches `Order` / `Cart` checkout / `OutboundEmail` and enables single-transaction cross-context integration without introducing a redundant `PaymentUnitOfWork` wrapper.

Do not introduce a parallel Transaction Manager or Unit of Work implementation that duplicates the existing infrastructure.

Do not bypass the established transaction mechanism with independent transaction handling.

### 3.2. Shared Application Services and Ports

Inspect and reuse relevant shared abstractions, including:

- `ClockPort`
- `LoggerPort`
- `TransactionRunnerPort`
- `RecurringJobSchedulerPort`
- `SecureTokenFactoryPort`

Use the existing shared abstraction when it satisfies the requirement.

Do not create Payment-specific replacements without a clear technical justification.

### 3.3. Shared Domain Abstractions

Inspect the existing shared domain implementations before creating common primitives.

Examples include:

- Base Entity abstractions.
- Domain Error abstractions.
- Unique ID Value Objects.

Do not introduce another generic base class or shared domain primitive when the existing implementation is suitable.

### 3.4. Persistence Infrastructure

Follow the established Prisma persistence conventions.

Inspect representative implementations for:

- Repository interfaces and implementations.
- Persistence mappers.
- Read repositories.
- Unique constraint handling.
- Prisma error translation.
- Transaction-aware database operations.
- Repository testing patterns.

Keep Prisma-specific details inside the appropriate Infrastructure layer.

Do not expose Prisma implementation details to the Domain layer.

Do not duplicate persistence utilities without establishing why existing utilities are unsuitable.

### 3.5. Configuration and Secrets

Follow the existing configuration and environment validation mechanisms.

Inspect:

- Environment schema definitions.
- Configuration loading.
- Existing secret and credential handling conventions.
- Existing module registration patterns.

Do not introduce an alternative configuration system.

Sensitive credentials must never be committed to source control, returned in API responses, or exposed through logs.

### 3.6. Logging and Error Handling

Reuse the project's shared logging and error-handling infrastructure.

Inspect:

- Shared application errors.
- Shared domain errors.
- Application error conventions inside existing contexts.
- Prisma error translation.
- Global HTTP exception handling.
- Existing error-to-HTTP mapping.

Payment-specific errors must follow established project conventions and must preserve the distinction between Domain, Application, and Infrastructure failures.

Do not create an independent global error-handling mechanism for Payment.

---

## 4. Background Jobs and Scheduling

The project already contains shared scheduling and queue-related infrastructure.

Relevant components include:

- `src/shared/application/ports/recurring-job-scheduler.port.ts`
- `src/shared/infrastructure/scheduling/`
- `src/queue/redis-client.factory.ts`

Existing bounded contexts also provide examples of scheduled jobs and processors:

- Cart expiration.
- Pricing compensation recovery.
- Promotion usage expiration.

Before implementing Payment background processing, inspect these implementations and determine how scheduling, registration, execution, retries, and error handling work.

Potential Payment background-processing responsibilities may include:

- Payment expiration handling.
- Recovery of payments with unresolved outcomes.
- Payment status inquiry and reconciliation.
- Recovery of incomplete refund operations.

These are implementation responsibilities to evaluate against the approved Payment architecture, not permission to invent additional business behavior.

**Mandatory rules:**

1. Reuse the existing scheduling and queue infrastructure.
2. Follow existing processor and scheduler conventions.
3. Do not create a separate Redis connection manager.
4. Do not introduce another queue infrastructure or scheduling abstraction.
5. Define retry and recovery behavior consistently with the approved Payment decisions.
6. Ensure background operations are safe against duplicate execution where required.
7. Verify how scheduled jobs are registered and managed by the existing application.

If the existing scheduling mechanism cannot support a specific requirement, document the limitation before proposing an extension.

---

## 5. Bounded Context Integration

Payment must respect the project's existing Domain-Driven Design boundaries.

Communication between bounded contexts must follow established integration conventions.

Inspect how existing contexts use:

- Public contracts.
- Application ports.
- Infrastructure adapters.
- Read interfaces.
- Authorization adapters.
- Cross-context application services.

For example, the Order context contains adapters for integrating with Cart, Identity Access, Menu, Organization Management, Pricing, Promotion, and Outbound Email.

Use these implementations as architectural references where relevant.

### Mandatory Integration Rules

1. Inspect the target context's public contracts before implementing an integration.
2. Inspect its application-level interfaces and ports.
3. Study existing adapters that integrate with the same context.
4. Follow the established dependency direction.
5. Keep integration code in the appropriate Infrastructure layer.
6. Do not directly access another bounded context's internal repositories.
7. Do not import another context's internal domain entities or persistence models as an integration shortcut.
8. Do not modify another context's internal implementation without a justified requirement and an explicit scope assessment.

Payment remains a single bounded context.

Its internal modules may have separate responsibilities, but they must not be turned into independent bounded contexts or microservices without an explicit architectural decision.

---

## 6. Domain Events and Integration Events

Existing contexts contain Domain Event definitions, including Order and Promotion.

The existence of Domain Event classes does not by itself establish how events are dispatched, persisted, delivered, or consumed.

Before implementing Payment events, the agent MUST investigate the complete existing event-handling mechanism.

Determine:

- How Domain Events are created.
- Where events are collected.
- How events are dispatched.
- Whether event dispatch participates in transaction boundaries.
- How application handlers or subscribers receive events.
- Whether cross-context integration uses a separate contract or event mechanism.
- Whether durable delivery, an Outbox mechanism, or retry handling already exists.

Do not assume that an Event Bus, Outbox, or reliable event delivery mechanism exists without verifying its implementation.

Reuse the actual established mechanism where available.

If a required capability is missing, record the gap and propose a solution that is consistent with the existing architecture.

Do not introduce a parallel event infrastructure without architectural justification.

---

## 7. No Parallel Architecture

The implementation agent must not introduce new architectural patterns simply because they are familiar or convenient.

Before introducing a new component:

1. Search the entire relevant project area for an existing equivalent.
2. Inspect how the existing implementation works.
3. Determine whether it can be reused directly.
4. Determine whether it can be extended.
5. Explain why reuse or extension is insufficient, if applicable.
6. Choose the smallest solution consistent with the existing architecture.
7. Document significant architectural decisions.

Avoid:

- Duplicating shared infrastructure.
- Creating alternative transaction mechanisms.
- Introducing unnecessary generic frameworks.
- Duplicating existing repository or mapper conventions.
- Creating independent logging, scheduling, configuration, or error-handling systems.
- Reorganizing unrelated bounded contexts.
- Changing established project-wide conventions as a side effect of Payment implementation.

Do not confuse a Payment-specific business requirement with a need to create a new shared infrastructure mechanism.

---

## 8. Follow Approved Payment Architecture and Decisions

The following documents define the intended Payment architecture, constraints, and implementation requirements:

- `ARCHITECTURE-SPECIFICATION.md`
- `ARCHITECTURAL-DECISIONS.md`
- `IMPLEMENTATION-PLAN.md`

All implementation work must remain consistent with these documents.

### Mandatory Rules

- Do not silently change an accepted architectural decision.
- Do not treat an open decision as an approved requirement.
- Do not invent missing business rules or external integration contracts.
- Do not implement functionality explicitly excluded from the approved scope.
- Identify conflicts between the Payment specification and the existing project architecture.
- Document proposed changes and their technical consequences before implementing significant deviations.

If a requirement is unclear, first inspect the relevant existing domain models, contracts, and implementations.

If it remains unresolved and materially affects correctness, record it as an open issue rather than inventing behavior.

---

## 9. Implementation Workflow

Implementation must follow the sequence below.

### Phase 1 — Project Discovery

Inspect the repository, existing architecture, relevant bounded contexts, shared infrastructure, and implementation conventions.

Produce the Project Discovery Report.

**Exit criteria:**

- Relevant project conventions are understood.
- Reusable infrastructure is identified.
- Relevant integration points are mapped.
- Architectural gaps are documented.

Do not begin feature implementation before completing this phase.

### Phase 2 — Architecture Mapping

Map Payment requirements to the existing project architecture.

Identify:

- Components that can be reused directly.
- Components that require extension.
- Payment-specific components that must be introduced.
- Transaction boundaries and persistence responsibilities.
- Cross-context dependencies.
- External gateway integration boundaries.
- Background-processing requirements.
- Missing capabilities and unresolved decisions.

**Exit criteria:**

The proposed implementation approach is consistent with both the existing project architecture and the approved Payment decisions.

### Phase 3 — Implementation Planning

Break the implementation into small, ordered tasks with explicit dependencies and acceptance criteria.

Follow `IMPLEMENTATION-PLAN.md`.

For each task, identify:

- Its business and technical purpose.
- Relevant architectural components.
- Dependencies on other tasks or bounded contexts.
- Expected source changes.
- Required tests.
- Acceptance criteria.

**Exit criteria:**

The implementation tasks are sufficiently clear to be executed and verified incrementally.

### Phase 4 — Incremental Implementation

Implement small, cohesive changes rather than introducing the entire Payment context in one large change.

For each task:

1. Review its requirements and dependencies.
2. Follow the approved architecture.
3. Reuse the appropriate shared infrastructure.
4. Implement the smallest cohesive change.
5. Add or update relevant tests.
6. Run the relevant checks.
7. Review the impact on existing bounded contexts.
8. Update the implementation-plan status with evidence.

Avoid unnecessary changes outside the Payment scope.

### Phase 5 — Verification

Verify the implementation against:

- Approved architectural decisions.
- Payment requirements and acceptance criteria.
- Existing project conventions.
- Domain behavior and invariants.
- Transaction boundaries and rollback behavior.
- Persistence constraints and migrations.
- Cross-context integration contracts.
- External gateway integration behavior.
- Idempotency and concurrency scenarios.
- Failure, retry, timeout, and recovery scenarios.
- Background job behavior, where applicable.

Run the relevant unit, integration, and end-to-end tests according to the project's testing conventions.

Do not report a test or verification step as successful unless it has actually been executed and its result is known.

### Phase 6 — As-Built Documentation

After implementation, create or update the post-implementation documentation based on the actual codebase.

Document the implemented system, not merely the original design.

Include:

- Actual architecture and module responsibilities.
- Implemented APIs and integration contracts.
- Database schema and migration changes.
- Gateway integration details.
- Transaction and recovery behavior.
- Tests executed and their actual results.
- Deviations from the approved architecture.
- Known limitations and unresolved issues.

---

## 10. Testing Requirements

Follow existing project testing conventions.

Before writing tests, inspect representative test files in relevant bounded contexts and shared infrastructure.

Pay attention to:

- Unit tests for Domain entities, Value Objects, policies, and domain services.
- Application handler tests.
- Repository and persistence adapter tests.
- Unit of Work and transaction tests.
- Dependency injection and module registration tests.
- Integration tests for cross-context interactions.
- HTTP controller and end-to-end tests.
- Background processor and scheduler tests.

Tests must verify behavior, not merely implementation details.

For Payment, pay particular attention to scenarios involving:

- Duplicate requests and idempotency.
- Concurrent operations.
- Transaction rollback.
- Gateway success and failure.
- Uncertain external outcomes.
- Retry and recovery behavior.
- Refund approval and processing.
- Invalid state transitions.
- Unauthorized operations.

Use the project's existing test setup, fixtures, mocks, and utilities.

Do not introduce a separate testing framework or configuration without a justified need.

---

## 11. Handling Architectural Gaps

A missing capability does not automatically justify creating a new architecture.

When an implementation requirement cannot be satisfied by existing project capabilities:

1. Confirm that the capability is genuinely missing.
2. Search for related and partially implemented mechanisms.
3. Determine whether an existing component can be extended.
4. Identify the affected bounded contexts and shared components.
5. Evaluate the effect on existing architectural boundaries.
6. Document the gap and proposed solution.
7. Record significant decisions in `ARCHITECTURAL-DECISIONS.md` where appropriate.
8. Implement only after the solution is consistent with the approved architecture.

Do not replace an existing mechanism merely because it is unfamiliar or requires further investigation.

---

## 12. Code Quality and Scope Control

All changes must preserve the project's established quality standards.

- Follow existing TypeScript and NestJS conventions.
- Preserve layer boundaries and dependency direction.
- Keep business rules in the appropriate Domain and Application layers.
- Keep infrastructure-specific code in Infrastructure.
- Avoid unnecessary coupling between bounded contexts.
- Follow existing dependency injection conventions.
- Keep database migrations and generated Prisma artifacts consistent with actual schema changes.
- Maintain backward compatibility where required.
- Do not modify unrelated modules without a documented reason.
- Do not leave placeholder implementations represented as completed functionality.
- Do not suppress test failures or type errors to make a task appear complete.

---

## 13. Implementation Progress and Reporting

Maintain `IMPLEMENTATION-PLAN.md` as the source of truth for implementation task progress.

Each task must use the canonical status vocabulary aligned with `IMPLEMENTATION-PLAN.md`:

- `NOT_STARTED`
- `IN_PROGRESS`
- `BLOCKED`
- `DONE`
- `DEFERRED`

A task may only be marked `DONE` when its implementation and required verification have actually been completed.

For blocked or partially completed tasks, record:

- The reason.
- The missing dependency or decision.
- The work already completed.
- The next required action.

At the end of each implementation phase, provide a concise report of completed work, verification results, deviations, and remaining blockers.

---

## 14. Completion Criteria

Payment implementation is not complete merely because its code has been written.

Completion requires:

- All required implementation-plan tasks have been addressed.
- Relevant tests have been executed.
- Required integration points have been verified.
- Database changes and migrations have been reviewed.
- Transaction and failure scenarios have been tested.
- Known limitations and unresolved issues have been documented.
- Significant deviations from approved architecture have been recorded.
- Post-implementation documentation reflects the actual implementation.

The final implementation report must clearly distinguish between:

- Completed work.
- Partially completed work.
- Blocked work.
- Unverified work.
- Known limitations.

Never claim completion based solely on code generation or the existence of source files.

---

## Final Engineering Principles

**Understand before implementing.**

**Reuse before creating.**

**Extend before duplicating.**

**Respect boundaries before integrating.**

**Verify before declaring completion.**

The objective is not to impose a new architecture on the Tarkhineh backend.

The objective is to implement Payment correctly, safely, and consistently within the architecture that already exists.