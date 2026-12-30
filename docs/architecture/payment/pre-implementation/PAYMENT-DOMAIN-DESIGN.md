# Payment Bounded Context — Domain Design

> **Stage:** 3 (Domain Modeling & Cross-Context Integration Design)
> **Context:** `src/contexts/payment` (single unified Bounded Context)
> **Scope:** V1 Online Gateway Payments Only (no Wallet, no Funding, no Mixed Tender, no Cash/POD)
> **Status:** Design Baseline (open business decisions explicitly flagged)
> **Date:** 2026-12-30

---

## 1. Ubiquitous Language

| Term | Canonical Meaning | Not To Be Confused With |
|---|---|---|
| **Payment** | The Payment-context aggregate representing the full online payable obligation for exactly one Order (anchored to its immutable `pricingQuoteId` and server-derived amount). | Order status, individual gateway call, or refund. |
| **Payment Obligation** | The business debt created by an Order (`orderId` + immutable `pricingQuoteId` + `orderPayableAmountInToman` + any approved `gatewayFeeInToman`). Enforced so at most one active or settled `Payment` exists per `orderId`. | Client-submitted amount. |
| **Payment Attempt** | A single attempt to collect the **entire** payable amount through exactly one pinned `GatewayProvider` and Organization-owned `MerchantAccount`. | Partial payment or split tender. |
| **Gateway Provider** | External PSP/acquiring API identified by a typed `GatewayProviderCode` (e.g., `FAKE`; future real PSPs like `ZARINPAL`, etc.). | Merchant Account. |
| **Merchant Account** | An Organization-owned acquiring relationship/credential binding for one `GatewayProvider` and one `environment` (`SANDBOX` \| `PRODUCTION`). Stores only a logical allowlisted `credentialSecretRef`, never plaintext secrets. | Branch credentials (prohibited in V1). |
| **Routing Policy** | Effective configuration governing allowed selection mode (`CUSTOMER_CHOICE`, `AUTOMATIC`, `BOTH`) and ordered `RoutingEntry` items. Defined centrally by Organization (`DEFAULT`) and inherited (`INHERIT`) or replaced (`OVERRIDE`) per Branch. | Merchant Account ownership. |
| **Routing Decision** | Deterministic record of why a particular `MerchantAccount` was chosen for a `PaymentAttempt` (`CUSTOMER_CHOICE`, `AUTOMATIC`, or `AUTOMATIC_FALLBACK`, plus strategy and timestamp). | Runtime adapter config. |
| **Provider Transaction** | The provider-side transaction identified by `providerTransactionId` (unique per `provider + merchantAccountId`) and optional `providerReference`. | Internal `PaymentAttempt.id`. |
| **Settlement** | Provider-verified confirmation (server-to-server) that the **full** payable amount in the matching currency/unit was captured for the pinned `MerchantAccount`. | Browser redirect query parameters. |
| **Unknown Outcome** | Financial safety state (`PaymentAttempt.status = UNKNOWN`, `Payment.status = REQUIRES_RECONCILIATION`, or `Refund.status = UNKNOWN`) indicating Tarkhineh cannot prove whether money moved. Blocks blind retry, fallback, and rerouting until reconciled. | Definitive failure (`FAILED`). |
| **Payment Deadline** | Platform-wide globally configured expiry materialized as `Payment.expiresAt` at creation time. | Organization/Branch timeout override (prohibited in V1). |
| **Idempotency Key** | Scoped client or system deduplication key paired with a SHA-256 `requestFingerprint`. Prevents duplicate execution of identical commands and rejects payload mismatches. | Business uniqueness of `orderId` (both are enforced independently). |
| **Refund / Refund Request** | Independent aggregate representing a full or partial return of funds against a verified `SUCCEEDED` `PaymentAttempt`, original `provider`, `merchantAccountId`, and `providerTransactionId`. Always starts in `REQUESTED` and requires Organization-manager approval before money movement. | Rewriting a successful `PaymentAttempt` to `FAILED`. |
| **Reconciliation** | Bounded, retry-safe process inquiring authoritative provider status to resolve `UNKNOWN` / stale in-flight attempts and refunds. | Blind retry or automatic failover. |
| **Manual Handling Path** | Explicit post-approval Refund state (`MANUAL_ACTION_REQUIRED`) used when the original provider cannot execute the requested refund via API. Resolved only by authorized manager confirmation. | Silently routing refund to another gateway or wallet. |

---

## 2. Internal Module Organization (Unified Bounded Context)

Payment remains **one unified Bounded Context** (`src/contexts/payment/`). Logical sub-domains are organized cohesively inside the standard layered folders — **not** separate contexts, databases, or microservices:

- **Payment** (`Payment`, `PaymentAttempt`, initiation, verification, cancellation, status history, outbox)
- **Gateway** (`PaymentGatewayPort`, `PaymentGatewayRegistry`, `GatewayCapabilities`, `FakePaymentGatewayAdapter`, `EnvPaymentSecretResolver`)
- **Routing** (`MerchantAccount`, `PaymentRoutingPolicy`, `RoutingEntry`, `GatewayRoutingPolicy`, `GatewayHealthStatus`, `PaymentRoutingService`)
- **Refund** (`Refund`, approval workflow, capacity reservation, execution, manual resolution, Branch-rejection trigger contract)
- **Reconciliation** (callback/webhook inbox, inquiry/recovery service, expiration service, outbox dispatcher, BullMQ scheduler/processor)

---

## 3. Aggregate Boundaries & Justifications

### 3.1 `Payment` Aggregate Root (owns `PaymentAttempt` entities)

- **Decision (`PaymentAttempt` as child entity vs. independent aggregate):**
  - **Recommended: Owned child entity inside `Payment`.**
  - **Trade-off evaluation:**
    - *Independent aggregate* gives smaller callback reads and direct FK references, *but* cross-aggregate invariants ("at most one active or `UNKNOWN` attempt per Payment", "only one `SUCCEEDED` attempt per Payment", "`Payment.status` stays strictly consistent with attempts") cannot be enforced purely inside the aggregate and still require locking the parent `Payment` row.
    - *Owned child entity* keeps attempt count naturally bounded (typically 1–5 retries per online order), enforces all retry-blocking, `UNKNOWN`-blocking, and single-settlement invariants directly in `Payment` aggregate methods, and eliminates cross-aggregate state drift. Callbacks and reconciliation lock the single `Payment` row via `SELECT ... FOR UPDATE` + optimistic `version`.
    - `Refund` still stores explicit immutable `paymentAttemptId` (FK to `payment_attempts.id`), `provider`, `merchantAccountId`, and `providerTransactionId` so refund execution/reconciliation never loses the exact transaction reference.
- **Root entity:** `Payment extends Entity<UniqueId>`
- **Owned entities:** `PaymentAttempt[]`
- **Value objects:** `PaymentMoney` (`orderPayableAmount`, `gatewayFeeAmount`, `payableAmount`, `refundedAmount`), `IdempotencyKey`, `PaymentDeadline`, `ProviderTransactionRef`, `PaymentStatusHistoryEntry`
- **Invariants:**
  - `payableAmount = orderPayableAmount + gatewayFeeAmount`, `orderPayableAmount > 0`, `gatewayFeeAmount >= 0`, `payableAmount > 0`, integer Toman (`0 <= n <= Number.MAX_SAFE_INTEGER`).
  - `0 <= refundedAmount <= payableAmount`.
  - Immutable references: `organizationId`, `branchId`, `orderId`, `customerId`, `pricingQuoteId`, `orderPayableAmount`, `gatewayFeeAmount`, `payableAmount`, `currency ('TOMAN')`.
  - `Payment` creation requires a trusted `OrderPaymentSnapshot` (never client amount).
  - At most **one** non-terminal/active/unknown attempt (`CREATED`, `INITIATION_PENDING`, `AWAITING_CUSTOMER`, `VERIFY_PENDING`, `UNKNOWN`) exists at any time.
  - At most **one** `SUCCEEDED` attempt exists at any time.
  - `PaymentAttempt` pins `provider`, `merchantAccountId`, and `amount` (= full `payableAmount`) immutably at creation.
  - While any attempt is `UNKNOWN` (i.e. `Payment.status === REQUIRES_RECONCILIATION`), starting a new attempt, automatic fallback, customer reselection, cancellation, and expiration are **strictly blocked**.
  - `SUCCEEDED` requires server-side verified evidence matching `provider`, `merchantAccountId`, `payableAmount`, and `currency`.
  - Late verified settlement arriving after `EXPIRED` / `CANCELLED` is **never discarded**: marks attempt `SUCCEEDED`, transitions Payment to `SUCCEEDED` with `lateSettlement = true`, and records audit/outbox event so funds are accounted for!
- **Persistence / Loading:** Loaded with attempts and statusHistory inside `TransactionRunner` (`findByIdForUpdate` / `findByOrderIdForUpdate` using `SELECT ... FOR UPDATE`). Optimistic `version` increment on every update.
- **Interactions:** Coordinates with `Order` via `OrderPaymentPort` (implemented by `OrderPaymentContractModule` — strict DAG, zero circular imports). Updates `Refund`-derived totals (`refundedAmount`, `PARTIALLY_REFUNDED`, `REFUNDED`) inside the same DB transaction locking the `Payment` row.

### 3.2 `MerchantAccount` Aggregate Root

- **Consistency boundary:** One Organization-owned acquiring account.
- **Root entity:** `MerchantAccount extends Entity<UniqueId>`
- **Value objects:** `GatewayProviderCode`, `CredentialSecretRef`, `branchEligibilityMode` (`ALL_BRANCHES` | `SELECTED_BRANCHES`) + `allowedBranchIds`
- **Invariants:**
  - `ownerType` is always `'ORGANIZATION'`; `ownerBranchId` is always `null` (V1 central ownership — ADR-003).
  - `provider` is immutable after creation; `environment` (`SANDBOX` | `PRODUCTION`) is immutable after creation.
  - `credentialSecretRef` matches strict allowlist pattern `/^[A-Z][A-Z0-9_]{2,63}$/` (logical ref only — never plaintext credential, never exposed in read APIs/logs).
  - If `branchEligibilityMode === 'ALL_BRANCHES'`, `allowedBranchIds` must be empty.
  - If `branchEligibilityMode === 'SELECTED_BRANCHES'`, `allowedBranchIds` must contain deduplicated non-empty IDs belonging to the same `organizationId`.
  - Only `ACTIVE` accounts can be routed for new attempts; `INACTIVE` / `SUSPENDED` accounts remain readable for verification, inquiry, reconciliation, and refunds of historical attempts.
- **Lifecycle:** Created `ACTIVE` (or `INACTIVE`), can toggle `ACTIVE ↔ INACTIVE`, or be `SUSPENDED` (and reactivated only explicitly). Never hard-deleted.

### 3.3 `PaymentRoutingPolicy` Aggregate Root

- **Consistency boundary:** One Organization default routing policy OR one Branch routing policy.
- **Root entity:** `PaymentRoutingPolicy extends Entity<UniqueId>`
- **Value objects:** `RoutingEntry[]` (`merchantAccountId`, `priority`, `customerSelectable`, `automaticEligible`, `enabled`)
- **Invariants:**
  - Organization policy: `ownerType = 'ORGANIZATION'`, `ownerBranchId = null`, `configurationMode = 'DEFAULT'`.
  - Branch policy: `ownerType = 'BRANCH'`, `ownerBranchId != null`, `configurationMode` ∈ `{'INHERIT', 'OVERRIDE'}`.
  - Under `INHERIT`, `entries` must be empty (effective list resolves dynamically from Organization policy filtered by branch eligibility).
  - Under `OVERRIDE`, `entries` replace Organization entries completely — **never** merged and **never** silently falling back to Organization entries if empty or all candidates ineligible (fails closed!).
  - No duplicate `merchantAccountId` within `entries`.
  - `priority` must be a non-negative safe integer (`0 <= priority <= 10_000`).
  - `selectionMode` ∈ `{'CUSTOMER_CHOICE', 'AUTOMATIC', 'BOTH'}`.
  - `routingStrategy` is `'PRIORITY_AND_HEALTH'` (V1).
- **Persistence:** Unique partial indexes enforce at most one `ORGANIZATION` policy per `organizationId` and at most one `BRANCH` policy per `(organizationId, ownerBranchId)`.

### 3.4 `Refund` Aggregate Root

- **Why independent aggregate:** Refunds have an independent multi-step approval/execution/reconciliation lifecycle occurring potentially days/weeks after Payment settlement, multiple partial refunds may exist per Payment, and embedding them in `Payment` would bloat settlement/callback loads.
- **Root entity:** `Refund extends Entity<UniqueId>`
- **Value objects:** `PaymentMoney` (`amount`), `IdempotencyKey`, `ProviderTransactionRef` (copied from winning `PaymentAttempt`), `RefundStatusHistoryEntry`
- **Immutable original-payment snapshot:** `paymentId`, `paymentAttemptId`, `orderId`, `organizationId`, `branchId`, `provider`, `merchantAccountId`, `providerTransactionId`, `currency ('TOMAN')`.
- **Invariants:**
  - `amount > 0` integer Toman.
  - May only be created against a Payment with verified settlement (`SUCCEEDED` or `PARTIALLY_REFUNDED`).
  - **Capacity invariant (under `Payment` row `FOR UPDATE` lock):**
    `sum(active/committed refunds: REQUESTED, APPROVED, PROCESSING, UNKNOWN, MANUAL_ACTION_REQUIRED, SUCCEEDED) + newAmount <= payment.payableAmount`.
  - `REJECTED`, `CANCELLED`, and `FAILED` refunds release reserved capacity (retrying a `FAILED` refund re-acquires the Payment row lock and re-validates capacity!).
  - **Approval gate (ADR-015):** Money movement (`startExecution` / `markManualActionRequired`) is **impossible** unless `status === APPROVED` with non-null `approvedByUserId` and `approvedAt`.
  - **Branch rejection idempotency (ADR-025):** `sourceType = 'ORDER_BRANCH_REJECTION'` with `sourceReferenceId = orderId` is protected by `UNIQUE("paymentId", "sourceType", "sourceReferenceId") WHERE "sourceReferenceId" IS NOT NULL`.
  - **No silent rerouting:** Refund always executes against the original `provider`, `merchantAccountId`, and `providerTransactionId`. Unsupported provider capabilities route to `MANUAL_ACTION_REQUIRED` post-approval, never to another provider.
  - **Manager resolution of manual refunds:** `MANUAL_ACTION_REQUIRED → SUCCEEDED` requires an authorized Organization manager (`ORGANIZATION_PAYMENTS_REFUNDS_APPROVE`), `manualReference`, and audit trail.

### 3.5 Supporting Records (Non-Aggregates)

- **`PaymentCallbackInboxRecord`**: Deduplicates provider callbacks/webhooks via `UNIQUE(provider, merchantAccountId, deduplicationKey)`.
- **`PaymentOutboxEvent`**: Durable transactional outbox (`PENDING | PROCESSING | PUBLISHED | DEAD`) committed atomically with Payment/Refund state changes.
- **`GatewayAccountHealth`**: Operational health projection per `merchantAccountId` (`HEALTHY | DEGRADED | UNHEALTHY`, `consecutiveFailures`, `consecutiveSuccesses`, `totalFailuresInWindow`, `totalRequestsInWindow`, `circuitOpenUntil`). Updated non-transactionally outside DB locks.

---

## 4. Value Objects

| Value Object | Exists Why / Business Protection | Reused? |
|---|---|---|
| `PaymentMoney` | Enforces integer Toman, `0 <= n <= Number.MAX_SAFE_INTEGER`, `BigInt` safe conversion (`fromBigIntToman` / `toBigInt`), `currency === 'TOMAN'`, overflow-checked `add` / `subtract` / `sum`, `isPositive()`. Zero floating-point math. | Local to Payment (matches `OrderMoney` / `pricing/Money` repo pattern without modifying unrelated contexts). |
| `IdempotencyKey` | Validates trimmed 1–128 visible non-whitespace ASCII characters (`/^[\x21-\x7E]{1,128}$/`). Prevents blank/control/oversized keys. | Payment-owned VO matching `customer-orders.controller.ts` validation rule. |
| `GatewayProviderCode` | Normalizes uppercase `/^[A-Z][A-Z0-9_]{1,31}$/` provider identifier without hardcoding one PSP. | New. |
| `CredentialSecretRef` | Enforces strict allowlist identifier `/^[A-Z][A-Z0-9_]{2,63}$/` so arbitrary DB values cannot probe `DATABASE_URL` or `JWT_ACCESS_SECRET`. | New. |
| `PaymentDeadline` | Encapsulates materialized `expiresAt: Date` and `isExpired(now)`. Prevents invalid dates and enforces `expiresAt > createdAt`. | New. |
| `RoutingEntry` | Immutable validated entry (`merchantAccountId`, `priority`, `customerSelectable`, `automaticEligible`, `enabled`). | New. |
| `ProviderTransactionRef` | Immutable non-empty `providerTransactionId` + optional sanitized `providerReference` (length-bounded, control-char stripped). | New. |
| `PaymentStatusHistoryEntry` / `RefundStatusHistoryEntry` | Immutable audit trail entries (`fromStatus`, `toStatus`, `actorType`, `actorUserId`, `reason`, `occurredAt`). | Follows `OrderStatusHistoryEntry` convention. |
| `UniqueId` | Entity identifier wrapper (UUID). | **Reused** from `src/shared/domain/value-objects/unique-id.vo.ts`. |

---

## 5. State Machines

### 5.1 `Payment` State Machine

| Current State | Trigger | Next State | Preconditions | Side Effects |
|---|---|---|---|---|
| *(none)* | `Payment.create(...)` | `PENDING` | Valid `OrderPaymentSnapshot`, `paymentEligible = true`, `payableAmount > 0`, `expiresAt > now` | History entry; `payment.created` event |
| `PENDING` | `startAttempt(...)` | `PROCESSING` | Not expired (`now < expiresAt`); no active/unknown attempt; account/provider pinned; amount = `payableAmount` | Appends `PaymentAttempt(CREATED)`; `payment.attempt_created` |
| `PROCESSING` | `recordAttemptAwaitingCustomer` / `markAttemptInitiationPending` / `markAttemptVerifyPending` | `PROCESSING` | Matching active attempt | Updates attempt status; history only on Payment status change |
| `PROCESSING` | `recordAttemptFailed(...)` | `PENDING` (if `now < expiresAt`) or `EXPIRED` (if `now >= expiresAt`) | Definitive non-settlement established | Attempt → `FAILED`; allows retry/fallback/reselection while `PENDING`; emits `payment.attempt_failed` (and `payment.expired` if expired) |
| `PROCESSING` | `recordAttemptUnknown(...)` | `REQUIRES_RECONCILIATION` | Timeout, network error, 5xx ambiguity, contradictory callback, or stale in-flight past grace | Attempt → `UNKNOWN`; **blocks all retries/rerouting/cancel/expire**; emits `payment.requires_reconciliation` |
| `PROCESSING` / `REQUIRES_RECONCILIATION` | `recordAttemptSucceeded(...)` | `SUCCEEDED` | Server-to-server verified proof matching full `payableAmount`, `currency`, `provider`, `merchantAccountId` | Attempt → `SUCCEEDED`; sets `succeededAt`, winning attempt ref; emits `payment.succeeded`; syncs `Order.paymentStatus = PAID` in same tx |
| `REQUIRES_RECONCILIATION` | `recordAttemptFailed(...)` (via inquiry) | `PENDING` (if `now < expiresAt`) or `EXPIRED` (if `now >= expiresAt`) | Provider inquiry definitively proves non-settlement | Attempt → `FAILED`; unblocks retry/fallback if still before deadline |
| `REQUIRES_RECONCILIATION` | `recordAttemptExpired(...)` (via inquiry) | `EXPIRED` | Provider inquiry confirms no settlement AND `now >= expiresAt` | Attempt → `EXPIRED`; emits `payment.expired` |
| `PENDING` | `expire(now)` | `EXPIRED` | `now >= expiresAt` AND no active/unknown attempt | History entry; emits `payment.expired` |
| `PENDING` | `cancel(actor, reason, now)` | `CANCELLED` | No active/unknown attempt; not settled | History entry; emits `payment.cancelled` |
| `PROCESSING` | `cancel(actor, reason, now)` | `CANCELLED` | Attempt is still `CREATED` (never transmitted to provider!) | Attempt → `CANCELLED`; Payment → `CANCELLED`; emits `payment.cancelled` |
| `PENDING` | `markTerminallyFailed(reason, now)` | `FAILED` | No active/unknown attempt; explicit terminal closure (e.g. policy max attempts) | History entry; emits `payment.failed` |
| `EXPIRED` / `CANCELLED` / `FAILED` | `recordLateVerifiedSettlement(...)` | `SUCCEEDED` | Verified provider settlement proof arrived late for an existing attempt of this Payment | Attempt → `SUCCEEDED`; sets `lateSettlement = true`, `succeededAt`; emits `payment.succeeded` (with `lateSettlement: true`); syncs `Order.paymentStatus = PAID` (Order/ops decides fulfillment vs refund) |
| `SUCCEEDED` | `applyRefundCompleted(delta)` | `PARTIALLY_REFUNDED` (if `newTotal < payableAmount`) or `REFUNDED` (if `newTotal === payableAmount`) | Verified/manager-confirmed `Refund.SUCCEEDED`; `refundedAmount + delta <= payableAmount` | Updates `refundedAmount`; syncs `Order.paymentStatus` |
| `PARTIALLY_REFUNDED` | `applyRefundCompleted(delta)` | `PARTIALLY_REFUNDED` or `REFUNDED` | Same as above | Updates `refundedAmount`; syncs `Order.paymentStatus` |

**Terminal states:** `CANCELLED`, `FAILED`, `EXPIRED` (except late verified settlement safety recovery), `REFUNDED`. `SUCCEEDED` and `PARTIALLY_REFUNDED` never revert to `PENDING`/`FAILED`.

### 5.2 `PaymentAttempt` State Machine

| Current State | Trigger | Next State | Preconditions | Side Effects |
|---|---|---|---|---|
| *(none)* | `Payment.startAttempt(...)` | `CREATED` | Pinned `provider`, `merchantAccountId`, `amount = payment.payableAmount`, monotonic `attemptNumber` | Records routing decision metadata |
| `CREATED` | `markInitiationPending(now)` | `INITIATION_PENDING` | Before outbound provider HTTP call (committed first!) | Sets `initiationStartedAt` |
| `CREATED` | `cancel(reason, now)` | `CANCELLED` | Never sent to provider | Sets `completedAt`, `failureCode` |
| `CREATED` | `expire(now)` | `EXPIRED` | Never sent to provider and past deadline | Sets `completedAt` |
| `INITIATION_PENDING` | `markAwaitingCustomer(refs, redirectUrl, now)` | `AWAITING_CUSTOMER` | Provider returned valid initiation token/URL | Persists `providerTransactionId` (if returned), `providerReference`, sanitized `redirectUrl`, `initiatedAt` |
| `INITIATION_PENDING` | `markFailed(code, msg, now)` | `FAILED` | Provider definitively rejected before charge | Sets `completedAt`, sanitized failure code/message |
| `INITIATION_PENDING` | `markUnknown(code, msg, now)` | `UNKNOWN` | Timeout, socket drop, 5xx, process crash past grace | Sets `lastUnknownAt`, `nextReconcileAt` |
| `AWAITING_CUSTOMER` | `markVerifyPending(now)` | `VERIFY_PENDING` | Callback/webhook arrived (untrusted trigger) | Marks verification started |
| `AWAITING_CUSTOMER` | `markUnknown(code, msg, now)` | `UNKNOWN` | Deadline + grace elapsed without verified outcome or contradictory callback | Schedules reconciliation inquiry |
| `AWAITING_CUSTOMER` | `markSucceeded(evidence, now)` | `SUCCEEDED` | Direct provider verification/inquiry confirms full settlement | Persists `providerTransactionId`, `providerReference`, `verifiedAt`, `completedAt` |
| `AWAITING_CUSTOMER` | `markFailed(code, msg, now)` | `FAILED` | Provider inquiry/verification definitively confirms no settlement | Sets `completedAt`, sanitized failure info |
| `VERIFY_PENDING` | `markSucceeded(evidence, now)` | `SUCCEEDED` | Verified full amount, currency, merchant account, provider ref | Persists settlement proof |
| `VERIFY_PENDING` | `markFailed(code, msg, now)` | `FAILED` | Verified definitive non-settlement | Sets `completedAt`, sanitized failure info |
| `VERIFY_PENDING` | `markUnknown(code, msg, now)` | `UNKNOWN` | Verify call timed out or returned ambiguous error | Schedules reconciliation inquiry |
| `UNKNOWN` | `markSucceeded(evidence, now)` | `SUCCEEDED` | Inquiry confirms full settlement | Clears reconciliation scheduling; sets `verifiedAt`, `completedAt` |
| `UNKNOWN` | `markFailed(code, msg, now)` | `FAILED` | Inquiry definitively confirms no settlement | Clears reconciliation scheduling; sets `completedAt` |
| `UNKNOWN` | `markExpired(now)` | `EXPIRED` | Inquiry confirms no settlement AND payment expired | Clears reconciliation scheduling; sets `completedAt` |
| `UNKNOWN` | `recordStillUnknown(now, nextAt)` | `UNKNOWN` | Inquiry still ambiguous or provider unreachable | Increments `reconcileAttempts`, backs off `nextReconcileAt` |
| `EXPIRED` / `FAILED` / `CANCELLED` | `markLateSucceeded(evidence, now)` | `SUCCEEDED` | Late server-verified proof matches this exact attempt's `provider` + `merchantAccountId` + `amount` | Flags `lateSettlement = true`; protects against unrecorded charges |

**Terminal states:** `SUCCEEDED` (strictly immutable), `FAILED` / `CANCELLED` / `EXPIRED` (immutable except late verified settlement safety recovery). Duplicate `SUCCEEDED` verification with identical `providerTransactionId` is an idempotent no-op; contradictory verification after `SUCCEEDED` triggers an alert/audit log without overwriting `SUCCEEDED`.

### 5.3 `Refund` State Machine

| Current State | Trigger | Next State | Preconditions | Side Effects |
|---|---|---|---|---|
| *(none)* | `Refund.request(...)` | `REQUESTED` | Parent Payment `SUCCEEDED` or `PARTIALLY_REFUNDED`; positive `amount <= remainingRefundable` (locked on Payment); valid idempotency key | **Reserves capacity**; history; `refund.requested` outbox event |
| `REQUESTED` | `approve(managerUserId, note, now)` | `APPROVED` | Authorized Org manager (`ORGANIZATION_PAYMENTS_REFUNDS_APPROVE`) | Sets `approvedByUserId`, `approvedAt`; `refund.approved` |
| `REQUESTED` | `reject(managerUserId, reason, now)` | `REJECTED` | Authorized Org manager | **Releases capacity**; sets `rejectedByUserId`, `rejectionReason`; `refund.rejected` |
| `REQUESTED` / `APPROVED` | `cancel(actorUserId, reason, now)` | `CANCELLED` | Before execution begins | **Releases capacity**; `refund.cancelled` |
| `APPROVED` | `startExecution(now)` | `PROCESSING` | Committed BEFORE outbound provider refund HTTP call | Increments `executionAttempts`; `refund.processing` |
| `APPROVED` | `requireManualHandling(reason, now)` | `MANUAL_ACTION_REQUIRED` | Provider lacks required full/partial refund capability | Retains capacity; `refund.manual_action_required` |
| `PROCESSING` | `markSucceeded(providerRefundRef, now)` | `SUCCEEDED` | Verified provider refund success | Permanently consumes capacity; updates `Payment.refundedAmount` + `Order.paymentStatus` in same tx; `refund.succeeded` |
| `PROCESSING` | `markFailed(code, msg, now)` | `FAILED` | Provider definitively rejected without moving money | **Releases capacity**; `refund.failed` |
| `PROCESSING` | `markUnknown(code, msg, now)` | `UNKNOWN` | Timeout / ambiguous refund response | **Retains capacity**; schedules reconciliation inquiry; `refund.unknown` |
| `PROCESSING` | `requireManualHandling(reason, now)` | `MANUAL_ACTION_REQUIRED` | Provider explicitly indicates API refund unsupported for transaction | Retains capacity; `refund.manual_action_required` |
| `UNKNOWN` | `markSucceeded(providerRefundRef, now)` | `SUCCEEDED` | Inquiry confirms refund completed | Updates `Payment.refundedAmount` + `Order.paymentStatus`; `refund.succeeded` |
| `UNKNOWN` | `markFailed(code, msg, now)` | `FAILED` | Inquiry confirms no refund occurred | Releases capacity; `refund.failed` |
| `UNKNOWN` | `recordStillUnknown(now, nextAt)` | `UNKNOWN` | Inquiry inconclusive | Increments `reconcileAttempts`, backs off `nextReconcileAt` |
| `UNKNOWN` | `escalateToManualHandling(managerUserId, reason, now)` | `MANUAL_ACTION_REQUIRED` | Authorized Org manager explicitly takes over after exhausted inquiry | Retains capacity; `refund.manual_action_required` |
| `FAILED` | `reopenForRetry(managerUserId, now)` | `APPROVED` | Authorized Org manager; under `Payment` row lock `amount <= remainingRefundable` | Re-reserves capacity; ready for retry execution |
| `FAILED` | `escalateToManualHandling(managerUserId, reason, now)` | `MANUAL_ACTION_REQUIRED` | Authorized Org manager; under `Payment` row lock `amount <= remainingRefundable` | Re-reserves capacity; manual ops path |
| `MANUAL_ACTION_REQUIRED` | `completeManually(managerUserId, manualRef, note, now)` | `SUCCEEDED` | Authorized Org manager; non-empty `manualRef` | Updates `Payment.refundedAmount` + `Order.paymentStatus`; `refund.succeeded` |
| `MANUAL_ACTION_REQUIRED` | `markManualFailed(managerUserId, reason, now)` | `FAILED` | Authorized Org manager confirms manual payout aborted/failed | Releases capacity; `refund.failed` |

**Terminal states:** `REJECTED`, `CANCELLED`, `SUCCEEDED`.

---

## 6. Critical Invariants & Enforcement Layer Matrix

| Invariant | Enforced Where |
|---|---|
| Positive integer Toman, `0 <= n <= Number.MAX_SAFE_INTEGER`, no floats | `PaymentMoney` VO + DB `BigInt` + `CHECK` constraints (documented; BigInt columns) |
| Client never supplies authoritative payment amount | Presentation DTO (`forbidNonWhitelisted: true`, no `amount` field) + Application loads `OrderPaymentSnapshot` |
| One `PaymentAttempt` collects full `payableAmount` via one `provider` + `merchantAccountId` | `Payment.startAttempt` + `PaymentAttempt` immutable fields |
| One `Payment` obligation per Order | Application check + DB unconditional unique index `payments_order_key` (`UNIQUE("orderId")`); failed/cancelled/expired Payments reopen safely via `Payment.reopenForNewAttempt` |
| At most one active/unknown `PaymentAttempt` per `Payment` | `Payment.startAttempt` + DB partial unique index `payment_attempts_active_payment_key` (`WHERE status IN ('CREATED','INITIATION_PENDING','AWAITING_CUSTOMER','VERIFY_PENDING','UNKNOWN')`) |
| At most one `SUCCEEDED` `PaymentAttempt` per `Payment` | `Payment.recordAttemptSucceeded` + `payments.succeededAttemptId` + DB partial unique index `payment_attempts_succeeded_payment_key` (`WHERE status = 'SUCCEEDED'`); independent late second captures record `EXCESS_SETTLED` |
| Unique `providerTransactionId` per `(provider, merchantAccountId)` | DB partial unique index `payment_attempts_provider_tx_key` (`WHERE "providerTransactionId" IS NOT NULL`) |
| Operation-level initiation idempotency across multiple fallback Attempts | `PaymentInitiationOperation` (`payment_initiation_idempotency`) + `PaymentAttempt.initiationId` + V2/V1 fingerprint comparison + DB unique `(organizationId, idempotencyKey)` |
| Different idempotency keys targeting same Order never violate one-Payment-per-Order | Canonical lock DAG `orders FOR UPDATE` → `payments_order_key` + `SELECT ... FOR UPDATE` on `Order` / `Payment` + `P2002` handling |
| `UNKNOWN` blocks retries, fallback, customer reselection, cancellation, expiry, and reopening | `Payment` aggregate guards + `PaymentAttempt` invariant + `REQUIRES_RECONCILIATION` initiation lease recovery |
| Settlement requires server-to-server verification matching amount/currency/provider/account | `PaymentSettlementService` + `Payment.recordAttemptSucceeded` + durable `payment_settlement_recoveries` fallback if Phase-3 DB commit is interrupted |
| Refund approval precedes money movement | `Refund.startExecution` / `Refund.requireManualHandling` require `status === APPROVED && approvedByUserId != null` + Authorization check |
| Two isolated refund accounting buckets never cross | `RefundCapacityPolicy`: Bucket 1 (`payment.payableAmount` minus non-`EXCESS_PAYMENT` refunds) vs Bucket 2 (`excessAttempt.amount` minus `EXCESS_PAYMENT` refunds for that attempt) under `orders → payments → refunds` lock order |
| Cancelled Order with settled Payment creates at most one Refund request per policy | `OrderCancellationCategory` (`BRANCH_REJECTED \| CUSTOMER_REQUESTED \| OPERATIONAL_FAILURE \| SYSTEM_EXPIRED`) + `PaymentBranchRejectionContract.onOrderCancelled` + `CancelledOrderRefundPolicy` + partial unique `refunds_source_key` (`WHERE "sourceReferenceId" IS NOT NULL`) |
| No DB transaction held open during external gateway HTTP call | Strict 3-phase orchestration: short TX (persist intent) → HTTP call outside TX → short TX (persist outcome + outbox + Order sync); Strategy A makes committed Phase 1 authoritative |
| Cross-context deadlock freedom & raw SQL retry safety | Canonical global lock DAG (`orders → payments → payment_initiation_idempotency → payment_attempts → refunds → outbox`) + `PrismaTransactionRunner` matching both `P2034` and raw `P2010` (`TransactionWriteConflict`) with fresh TX aggregate reload |
| Secrets never stored in DB, returned in API, or logged | `CredentialSecretRef` allowlist (immutable once transactions exist via `MerchantAccountCredentialRefLockedError`) + `EnvPaymentSecretResolver` + redacted replay URLs + Pino redaction paths |
| Callback/webhook deduplication with failure recovery | `payment_callback_inbox` (`RECEIVED \| PROCESSED \| FAILED_RETRYABLE`) — only marks `PROCESSED` inside Phase-3 settlement TX |

---

## 7. Routing Policy & Health Strategy (Internal Routing Module)

1. Load `OrderPaymentSnapshot` (validates `organizationId`, `branchId`, `orderId`, `paymentEligible`, `orderPayableAmountInToman`, `currency`).
2. Load Branch `PaymentRoutingPolicy` (if exists) and Organization `PaymentRoutingPolicy`.
   - If Branch policy exists with `OVERRIDE`: use **only** Branch entries (fail closed if empty or all ineligible — never fall back to Organization!).
   - Otherwise (`INHERIT` or no Branch policy): use Organization entries.
3. Filter entries where:
   - `enabled === true`
   - `MerchantAccount` exists, belongs to `organizationId`, `status === 'ACTIVE'`, matches runtime `environment`
   - Branch is permitted by `MerchantAccount.branchEligibilityMode` (`ALL_BRANCHES` or `allowedBranchIds.includes(branchId)`)
   - Gateway adapter is registered in `PaymentGatewayRegistry`, supports `currency`, `environment`, and `supportsInitiation`
   - Secret resolver confirms credentials exist (`hasCredential(secretRef) === true`, without returning the secret!)
   - For `CUSTOMER_CHOICE`: `selectionMode` ∈ `{'CUSTOMER_CHOICE', 'BOTH'}` and `entry.customerSelectable === true`
   - For `AUTOMATIC` / `AUTOMATIC_FALLBACK`: `selectionMode` ∈ `{'AUTOMATIC', 'BOTH'}` and `entry.automaticEligible === true` (and exclude failed attempt's `merchantAccountId` on fallback when another eligible candidate exists).
4. **Automatic Priority + Health Selection (`OPEN-09` configurable baseline):**
   - Rank health tier: `HEALTHY (0)` → `DEGRADED (1)` → `UNHEALTHY` (excluded while circuit is open `circuitOpenUntil > now`, unless explicit config permits fallback).
   - Within the same health tier, sort by ascending numeric `priority`, then deterministic `merchantAccountId` ascending tie-breaker.
   - All thresholds (`unhealthyFailureThreshold`, `degradedFailureThreshold`, `circuitOpenDurationSeconds`) live in an explicit configurable `GatewayHealthPolicyConfig` — clearly marked as **OPEN-09 pending product ratification**.
   - **Retry/fallback guard:** Fallback and customer reselection are permitted **only** when no attempt is `UNKNOWN` or in-flight.

---

## 8. Order & Pricing Integration Design

### 8.1 Dependency Graph (Strict DAG — Zero Circular Imports)

```text
OrderModule  ──imports──▶  PaymentModule  ──imports──▶  OrderPaymentContractModule  ──imports──▶  PrismaModule
```

- **`OrderPaymentContractModule`** (new minimal module in `src/contexts/order/`):
  - Exports `ORDER_PAYMENT_CONTRACT` (`src/contexts/order/contracts/order-payment.contract.ts`):
    - `findOrderPaymentSnapshot(orderId, tx?)` and `findOrderPaymentSnapshotForUpdate(orderId, tx)` → `OrderPaymentSnapshot | null` (includes `orderId`, `organizationId`, `branchId`, `customerId`, `pricingQuoteId`, `orderStatus`, `paymentStatus`, `cancellationCategory`, `orderPayableAmountInToman`, `gatewayFeeAmountInToman: 0`, `payableAmountInToman`, `currency: 'TOMAN'`, `paymentEligible`, `orderVersion`)
    - `recordOrderPaid(input, tx)` → updates `Order.paymentStatus = PAID`, `Order.paidAt = settledAt` idempotently (does **NOT** change `Order.status`!)
    - `recordOrderRefundStatus(input, tx)` → updates `Order.paymentStatus = PARTIALLY_REFUNDED | REFUNDED` idempotently (for authoritative Bucket 1 refunds; `EXCESS_PAYMENT` Bucket 2 refunds never alter `Order.paymentStatus`)
  - Payment **never** accesses `prisma.order` directly or imports `Order` entity.
- **`PaymentBranchRejectionContract`** (exported by `PaymentModule`):
  - `src/contexts/payment/contracts/payment-branch-rejection.contract.ts`
  - `onOrderCancelled(input, tx)` → called by `CancelOrderByStaffHandler` and `CancelOrderByCustomerHandler` inside the **same `TransactionRunner` transaction**:
    - Explicitly separates `cancellationCategory` (`BRANCH_REJECTED | CUSTOMER_REQUESTED | OPERATIONAL_FAILURE | SYSTEM_EXPIRED | LEGACY_UNCLASSIFIED`) from cancellation actor (`STAFF` no longer implies `BRANCH_REJECTED`).
    - When `isPaid` is true: creates **exactly one** `Refund` in `REQUESTED` status per `CancelledOrderRefundPolicy` (preserving `OPEN-05` & `OPEN-16` as open business rules, awaiting Organization manager approval).
    - When Order is cancelled before payment confirmation and a verified provider settlement later arrives, `PaymentSettlementService` evaluates `CancelledOrderRefundPolicy` inside Phase 3 under canonical lock order (`orders → payments → ... → refunds`) so late-settled funds are never stranded.
- **Gateway Fee Representation (`OPEN-12`):**
  - Existing `PriceQuoteContractView` and `OrderPricingBreakdown` do not contain a gateway fee.
  - `Payment` explicitly carries `orderPayableAmountInToman`, `gatewayFeeInToman` (`0` until `OPEN-12` is ratified), and `payableAmountInToman`. No formula is invented; `Order.finalTotalInToman` is never modified silently.
- **Order `Order.confirm` backward compatibility (`OPEN-05`):**
  - Existing `Order` workflow and E2E tests confirm orders without requiring online payment first. `Order.confirm` is left unchanged until product owner ratifies whether online payment must precede branch confirmation.

---

## 9. Domain Events & Durable Transactional Outbox

Because Stage 1 confirmed Tarkhineh has **no** general domain-event bus or generic Outbox (`OutboundEmailMessage` is email-only):

- `Payment` and `Refund` collect in-memory domain events via `pullDomainEvents()` (matching `Order` convention).
- Every state-changing Payment/Refund transaction atomically inserts corresponding rows into **`payment_outbox_events`** (`eventId`, `eventType`, `schemaVersion = 1`, `aggregateType`, `aggregateId`, `organizationId`, `branchId`, `orderId`, `paymentId`, `payload` — sanitized, zero secrets/PII, `status = PENDING`, `occurredAt`).
- Event types emitted:
  - `payment.created`, `payment.reopened`, `payment.attempt_created`, `payment.attempt_failed`, `payment.requires_reconciliation`, `payment.succeeded` (includes `lateSettlement`), `payment.excess_settled`, `payment.failed`, `payment.cancelled`, `payment.expired`
  - `refund.requested`, `refund.approved`, `refund.rejected`, `refund.cancelled`, `refund.processing`, `refund.unknown`, `refund.manual_action_required`, `refund.succeeded`, `refund.failed`
- A BullMQ recurring job (`PaymentOutboxDispatcherScheduler` / `Processor`) claims due `PENDING` rows with lease locking (`lockedBy`, `lockedUntil`), records local structured delivery via `LOCAL_LOG_V1` (`PaymentOutboxDispatcherService`), and marks `PUBLISHED` (meaning dispatched to V1 local structured log sink — **no external broker or cross-context async consumer exists in V1**).
- Strongly consistent `Order` & `Refund` integration updates happen synchronously inside PostgreSQL transactions (`ORDER_PAYMENT_CONTRACT` / `PAYMENT_BRANCH_REJECTION_CONTRACT`), while `payment_outbox_events` provides durable local dispatch telemetry and an extension seam for future external message brokers.

---

## 10. Open Business Decisions Preserved (Not Silently Decided)

| ID | Open Decision | Technical Boundary Implemented |
|---|---|---|
| `OPEN-01` | First real production gateway provider | Provider-neutral `PaymentGatewayPort` + `PaymentGatewayRegistry` + `FakePaymentGatewayAdapter` (disabled in production) |
| `OPEN-02` | Central Merchant Account contractual branch coverage | `MerchantAccount.branchEligibilityMode` (`ALL_BRANCHES` \| `SELECTED_BRANCHES`) |
| `OPEN-03` | First provider denomination conversion (Toman confirmed in Order/Pricing!) | Integer Toman in domain; conversion isolated inside future provider adapter |
| `OPEN-05` | Exact payable Order states & whether `Order.confirm` requires `PAID` | `Order.paymentStatus` decoupled from `Order.status`; `Order.confirm` unchanged |
| `OPEN-06` | Global payment timeout duration & retroactive change effect | `PAYMENT_DEFAULT_TIMEOUT_SECONDS` env var; materialized on `Payment.expiresAt` at creation |
| `OPEN-08` | Customer choice: all eligible gateways vs. configured subset | `RoutingEntry.customerSelectable` boolean per entry |
| `OPEN-09` | Health signals, thresholds, priority/health ordering, tie-breaking | Configurable `GatewayHealthPolicyConfig` behind `GatewayRoutingPolicy` |
| `OPEN-10` | Production env-var provisioning & rotation operations | Allowlisted `PAYMENT_CREDENTIAL_<REF>` resolver with `credentialConfigured` boolean only |
| `OPEN-11` | Real provider callback/webhook signature & replay scheme | Capability-gated `validateCallback` + `payment_callback_inbox` deduplication |
| `OPEN-12` | Customer-borne gateway fee formula, basis, and legal/PSP permissibility | Explicit `gatewayFeeInToman = 0` field on `Payment` & `OrderPaymentSnapshot`; zero formula invented |
| `OPEN-14` | Refund reasons, evidence, and extended workflow beyond manager approval | `reason` + `note` + `manualReference` fields + mandatory `ORGANIZATION_PAYMENTS_REFUNDS_APPROVE` |
| `OPEN-15` | Real provider partial/full refund API capabilities | Capability checks (`supportsFullRefund`, `supportsPartialRefund`) + `MANUAL_ACTION_REQUIRED` fallback |
| `OPEN-16` | Exact refund amount for Branch-rejected paid Order (full vs. partial) | Isolated `BranchRejectionRefundPolicy` (provisional full remaining refundable amount; manager must approve before money movement) |
