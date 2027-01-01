# Payment Context Maturity, Order Integration, and Real Gateway Readiness Assessment

**Audit Date:** `2027-01-01`  
**Repository:** `/home/amirali/Desktop/tarkhineh-backend`  
**Audited Branch / HEAD:** `payment` @ `cf733cf31fef793e349ec9c3b81c58bc80801764` (`Fri Jan 1 14:45:07 2027 +0330`, Author: `Amirali Moradinia`)  
**Comparison Baseline:** `main` & `origin/main` @ `0fdfdd3` (`0` commits behind, `4` commits ahead)  
**Assessment Scope:** Independent read-only audit of code, Prisma schema, migrations, architectural decisions, security, end-to-end financial integrity, `main`-branch merge readiness, Guest-to-Checkout journey, and Real PSP readiness. Only this report file was created; zero source, schema, migration, or test files were modified.

---

## 1. Executive Summary

The Payment Bounded Context on branch `payment` (`cf733cf`) is **architecturally mature and strongly engineered at its internal core**, especially across financial arithmetic (`BigInt` / integer Toman), concurrency locking (`FOR UPDATE` canonical lock DAG + PostgreSQL partial unique indexes + SQL `CHECK` constraints + `ON DELETE RESTRICT`), late-settlement/excess-settlement recovery, Two-Bucket refund isolation, crash recovery (`PaymentInitiationOperation`, `PaymentSettlementRecovery`, stale `PROCESSING` refunds), and Order-to-Payment contract integration (`OrderPaymentContractModule`). Dedicated Payment, Order, Pricing, and Promotion unit suites (**32/32 files, 156/156 tests**), PostgreSQL core integration suites (**7/7 files, 37/37 tests**), and full-stack HTTP+DB+Redis E2E tests (**12/12 files, 48/48 tests**) all pass against `FakePaymentGatewayAdapter`.

However, **four critical realities** separate internal backend strength from production and merge completeness:

1. **Pre-existing/cross-context full-repo test suite failures exist on branch `payment`:** While targeted Payment/Order/Pricing/Promotion tests pass cleanly, running the full repository unit command (`npm test`) fails **14 of 205 files (23 tests)** outside Payment/Order (`10` `menu` unit specs, `2` `access-control` specs broken by newly added Payment permissions without syncing the unit test expectations, `1` `organization.spec.ts` unit test, and `1` `cart` handler spec `claim-guest-cart.handler.spec.ts:296`). Full integration (`npm run test:integration`) also exits `1` because `9` older `identity-access`, `outbound-email`, and `access-control` integration files reject `.env.test`'s `tarkhineh_test` DB name (hardcoding `tarkhineh_db`).
2. **Real PSP integration is 0% implemented and blocked on 5 contract/security gaps + unresolved business decisions:** Only `FakePaymentGatewayAdapter` is registered (`PaymentModule`, `NODE_ENV !== 'production'`). Before building the first real PSP Sandbox adapter, the codebase needs provider-transaction callback lookup (when PSPs omit custom `attemptId`), customer contact / order metadata / Toman-to-Rial unit conversion on `PaymentGatewayPort`, `redirectUrl` HTTPS/allowlist validation, and secret/KMS & operational answers (`OPEN-01`, `OPEN-03`, `OPEN-10`, `OPEN-11`, `OPEN-12`, `OPEN-15`, `OPEN-16`).
3. **Outbox delivery is log-only (`LocalLogPaymentOutboxSink`):** The `PaymentOutboxDispatcherService` claims events with PostgreSQL `SKIP LOCKED` and lease recovery, but its wired `PAYMENT_OUTBOX_SINK_PORT` (`LocalLogPaymentOutboxSink`) only writes a structured log line and marks events acknowledged (`LOCAL_LOG_V1`); no external broker or cross-context consumer exists.
4. **Full browser Customer Journey (`Guest Cart → Login → Checkout → Payment`) cannot be verified end-to-end:** No frontend repository or browser runtime exists in the workspace, and even on the backend, `/auth/login/email` does **not** automatically merge/claim guest carts (the frontend must explicitly call `POST /cart/claim`, `merge`, or `replace`), and no single E2E spec executes the unbroken guest-cookie → login → claim → checkout → payment chain.

---

## 2. Required Direct Answer Table

| Question | Direct Verdict | Concrete Basis in Inspected State (`cf733cf`) |
| --- | --- | --- |
| **A. Is Order genuinely connected to Payment?** | **YES (Backend contract, state sync, and E2E verified)** | `OrderModule → PaymentModule → OrderPaymentContractModule` connects Order and Payment cleanly without circular dependencies. `Payment` locks the `orders` row (`FOR UPDATE`), derives authoritative `finalTotalInToman` and `pricingQuoteId` server-side, updates `orders.paymentStatus` (`PAID`, `PARTIALLY_REFUNDED`, `REFUNDED`) atomically inside the settlement/refund DB transaction, and creates idempotent `REQUESTED` refunds on `BRANCH_REJECTED` cancellations (`payment.e2e-spec.ts`, `payment-pricing-flow.e2e-spec.ts`). |
| **B. Can Payment be trusted as a bounded context at current maturity?** | **YES for Fake-Gateway dev/test workflows; CONDITIONAL for real PSP** | Strong domain invariants, SQL `CHECK` + partial unique indexes, canonical lock DAG, Two-Bucket refund accounting, durable recovery records, and 14 PostgreSQL concurrency tests pass. Trust is limited for production by fake-only gateway, log-only outbox sink (`LocalLogPaymentOutboxSink`), missing `redirectUrl` allowlist, and unresolved `OPEN-*` business policies. |
| **C. Can this branch be merged into `main`?** | **`READY TO MERGE WITH CONDITIONS`** | TypeScript (`tsc` x2), `nest build`, `oxlint`, Prisma validate/migrate, and 12/12 E2E suites all pass. Before merging into `main`, the team must fix the 2 `access-control` permission unit specs regressed by adding Payment permissions (and either fix or explicitly triage the other 12 pre-existing failing unit specs and DB-name mismatch in `test:integration`). |
| **D1. Can a real PSP Sandbox integration project begin now?** | **`READY WITH ARCHITECTURAL CONDITIONS`** | Core domain/orchestration contracts isolate provider calls behind `PaymentGatewayPort`, but 4 port/handler gaps should be addressed at the start of Sandbox work: (1) fallback callback lookup by `providerTransactionId` before signature check, (2) adding optional customer phone/email, order number, and Rial/Toman scaling metadata to `InitiateGatewayPaymentInput`, (3) HTTPS/host allowlist validation on adapter-returned `redirectUrl`, and (4) settling `OPEN-01` & `OPEN-03`. |
| **D2. Can real-money transactions be processed today?** | **NO — `NOT READY FOR REAL-MONEY TRANSACTIONS`** | No production PSP adapter exists (`FakePaymentGatewayAdapter` is hard-blocked in `NODE_ENV=production`), `EnvPaymentSecretResolver` uses env vars rather than hardened KMS/rotation (`OPEN-10`), Outbox is log-only, alerting/metrics sinks and manual reconciliation operator UI/runbooks for `OPEN-05`/`12`/`14`/`16` are incomplete, and zero live PSP chaos/sandbox verification exists. |
| **E. Does Guest Cart → Login → Checkout → Payment work completely?** | **`BLOCKED BY MISSING FRONTEND OR EXTERNAL DEPENDENCY`** | Every backend capability exists and passes its own E2E spec (`cart.e2e-spec.ts`, `login-email.e2e-spec.ts`, `order.e2e-spec.ts`, `payment.e2e-spec.ts`, `payment-pricing-flow.e2e-spec.ts`). However: (1) no frontend codebase/runtime exists locally to verify cookie/CSRF forwarding and browser redirect flows, (2) login does not auto-claim guest carts (client must call `POST /cart/claim`/`merge`/`replace`), and (3) no single backend E2E test chains unauthenticated guest cart → login → claim → checkout → payment. |

---

## 3. Exact Git Baseline and Workspace State

| Attribute | Verified Value |
| --- | --- |
| **Current Branch** | `payment` (tracking `origin/payment`) |
| **HEAD Commit SHA** | `cf733cf31fef793e349ec9c3b81c58bc80801764` |
| **HEAD Commit Date & Author** | `Fri Jan 1 14:45:07 2027 +0330` — `Amirali Moradinia` |
| **HEAD Commit Message** | `feat(payment): enhance payment processing reliability with multi-worker support and outbox event handling` |
| **Local `main` & `origin/main`** | Both at `0fdfdd3` (`Merge pull request #13 from amiralim1377/docs/payment-online-only-scope`) |
| **Branch Divergence (`main...HEAD`)** | `0` commits behind `main`; `4` commits ahead (`534de82`, `472b5ca`, `7f68d7d`, `cf733cf`) |
| **Diff Scope (`main...HEAD`)** | `160` files changed (`+35,714 / -397`); non-Payment diff (`:!src/contexts/payment :!test/*/payment`) = `91` files changed (`+10,859 / -397`) including `10` Prisma migrations |
| **Uncommitted Worktree Changes** | ` D PAYMENT-PRODUCTION-READINESS-ASSESSMENT.md` (512 lines deleted unstaged; preserved untouched). No staged or untracked changes existed prior to writing this report. |
| **Frontend Availability** | None in workspace or sibling directories under `/home/amirali/Desktop` (`clean-architecture-ddd-shop`, `clean-shop-main`, `nest-app`, `nestjs-blog-platform`, `tarkhineh-backend`). |

---

## 4. Order-to-Payment Integration Assessment

### 4.1 Architecture & Cross-Context Boundary

Order and Payment communicate through an **acyclic contract boundary**:

- `src/contexts/order/order-payment-contract.module.ts`: minimal module importing only `PrismaModule` and exporting `ORDER_PAYMENT_CONTRACT` (`PrismaOrderPaymentContractService`).
- `src/contexts/payment/payment.module.ts`: imports `OrderPaymentContractModule` (NOT `OrderModule`) and exports only `PAYMENT_BRANCH_REJECTION_CONTRACT` (`PaymentBranchRejectionService`).
- `src/contexts/order/order.module.ts`: imports `PaymentModule` for branch-rejection refund triggering (`OrderModule -> PaymentModule -> OrderPaymentContractModule`).

No circular module dependencies or cross-context repository imports exist.

### 4.2 Authoritative Obligation, Eligibility & Ownership

Inspecting `PrismaOrderPaymentContractService` (`src/contexts/order/infrastructure/payment/prisma-order-payment.contract-service.ts:24-122`):

- **Server-side amount ownership:** Payment initiation (`InitiatePaymentHandler`) and Order lookup lock the `orders` row (`SELECT "id" FROM "orders" WHERE "id" = ${orderId} FOR UPDATE`), reading `finalTotalInToman` converted via `OrderMoney.fromBigIntToman(...)`, `pricingQuoteId`, `organizationId`, `branchId`, `customerId`, `status`, and `paymentStatus`. `gatewayFeeAmountInToman` is hardcoded `0` (`OPEN-12`, line 93). Client-submitted monetary amounts are rejected by strict DTO validation / server authority (`payment.e2e-spec.ts` line 528; `payment-pricing-flow.e2e-spec.ts` line 292).
- **Eligibility rule (`line 116-119`):** `paymentEligible` requires `status === ORDER_STATUS.PENDING && paymentStatus === ORDER_PAYMENT_STATUS.UNPAID && orderPayable > 0`. Cancelled, already-paid, confirmed, or zero-total (`0` Toman after 100% discount) orders are rejected (`ORDER_PAYABLE_AMOUNT_NOT_POSITIVE` / eligibility error).
- **One Payment per Order:** Enforced both in `Payment` aggregate rules and PostgreSQL unique constraint `payments_order_key` (`prisma/models/payment.prisma:250`). Subsequent payment attempts create `PaymentAttempt` children under the single `Payment` row (`Payment.reopenForNewAttempt` + `startAttempt`).

### 4.3 Verified Settlement & Cancellation/Refund Synchronization

- **Settlement sync (`prisma-order-payment.contract-service.ts:124-146`):** Inside the settlement ACID transaction, `recordOrderPaid` updates `orders` using an idempotent & monotonic conditional update (`WHERE id = orderId AND paymentStatus = 'UNPAID'`, setting `PAID`, `paidAt`, `version + 1`), preventing duplicate settlement replays or late regressions from `PARTIALLY_REFUNDED`/`REFUNDED` back to `PAID`.
- **Cancelled order & late settlement handling:** Branch rejection sets `OrderCancellationCategory.BRANCH_REJECTED` (`prisma/models/order.prisma:29-34`) and calls `PaymentBranchRejectionService` to synchronously create one idempotent `REQUESTED` refund (`OPEN-16` provisional default = full remaining refundable amount). Late settlements arriving after Order cancellation persist settlement truth and apply `CancelledOrderRefundPolicy`: `BRANCH_REJECTED`, `OPERATIONAL_FAILURE`, `SYSTEM_EXPIRED` auto-create a `REQUESTED` refund; `CUSTOMER_REQUESTED` / `LEGACY_UNCLASSIFIED` create an approval-gated `REQUESTED` refund marked with `OPEN-05` policy review metadata (`cancelled-order-refund.policy.ts:30-77`).
- **Remaining Order-Payment gaps:** `OPEN-05` (exact payable Order states and post-payment Order lifecycle confirmation) and `OPEN-16` (branch-rejection full vs partial refund rule) remain unratified product decisions. Also, Order confirmation from `PENDING` -> `CONFIRMED` remains an explicit staff/branch lifecycle action rather than an automatic settlement side effect (`OPEN-05`).

---

## 5. Payment Domain & State-Machine Maturity Assessment

### 5.1 Core Building Blocks

- **Aggregates & Entities:** `Payment` (`1269` lines, versioned optimistic concurrency), `PaymentAttempt` (`844` lines, attempt-level credential pinning `credentialSecretRef` + `credentialVersion`), `Refund` (`1078` lines, Two-Bucket isolation `STANDARD` vs `EXCESS_PAYMENT`), `MerchantAccount` (tenant-bound credential ref + `hasTransactions` lock + version rotation), `PaymentRoutingPolicy` / `PaymentRoutingEntry`, `GatewayAccountHealth`.
- **Supporting Persistence Models (`prisma/models/payment.prisma`):** `PaymentInitiationOperation` (per-org idempotency + payload fingerprint + lease escalation), `PaymentStatusHistory` & `RefundStatusHistory` (`ON DELETE RESTRICT` + unique `(id, sequence)`), `PaymentCallbackInbox` (`payment_callback_inbox_dedup_key` unique), `PaymentSettlementRecovery` (Phase-3 crash recovery table), `PaymentOutboxEvent` (`SKIP LOCKED` polling + `lockedUntil`).
- **Database Safety:** Migrations `20270101142000_payment_financial_check_constraints` and `20270101142100_payment_history_delete_restrict` enforce SQL-level invariants (`payableAmountInToman = orderPayableAmountInToman + gatewayFeeAmountInToman`, `refundedAmountInToman BETWEEN 0 AND payableAmountInToman`, non-zero amounts, monotonic timestamps, and deletion protection). Partial unique indexes enforce at most one active `PaymentAttempt` (`payment_attempts_active_payment_key`) and one winning `SUCCEEDED` attempt (`payment_attempts_succeeded_payment_key`).
- **Canonical Lock DAG:** `orders -> payments -> payment_initiation_idempotency -> payment_attempts -> refunds -> outbox/history`, verified deadlock-free under concurrent settlement/cancellation/initiation stress tests (`payment-remediation-concurrency.integration.spec.ts`).

### 5.2 Complete 20-Scenario Concurrency, Idempotency & State-Machine Matrix

| # | Scenario | Enforced Code / DB Behavior | Verification Status |
| --- | --- | --- | --- |
| **1** | Customer repeats same initiation request sequentially | `PaymentInitiationOperation` (`payment_init_idem_org_key`) matches V2/V1 request fingerprint inside replay window and returns recorded result without new Attempt. | **IMPLEMENTED AND VERIFIED** (`payment-remediation-concurrency.integration.spec.ts`) |
| **2** | Two identical initiation requests run concurrently | Second worker acquires row lock / sees `IN_PROGRESS`; returns conflict (`CONCURRENT_IN_PROGRESS`) while lease active rather than spawning a duplicate Attempt. | **IMPLEMENTED AND VERIFIED** (`Scenario 3 & 4`) |
| **3** | Same idempotency key with different payload | `requestFingerprint` mismatch throws idempotency conflict error; refuses cross-order or tampered reuse. | **IMPLEMENTED AND VERIFIED** (`payment-application.spec.ts`, `payment.e2e-spec.ts`) |
| **4** | Previous Attempt fails; customer retries | Failed Attempt (`FAILED`) unblocks `findActiveOrUnknownAttempt()`; `Payment.recordAttemptFailed` moves `Payment` to `PENDING` (or `EXPIRED` if past deadline); new `PaymentAttempt` (`attemptNumber + 1`) is created. | **IMPLEMENTED AND VERIFIED** (`payment.e2e-spec.ts`) |
| **5** | Attempt times out / expires; customer retries overdue `PENDING` | `Payment.reopenForNewAttempt` (`payment.entity.ts:264-334`) explicitly accepts overdue `PENDING` (`_deadline.isExpired(now)`), transitions `PENDING -> EXPIRED -> PENDING` in audit history, extends deadline, and permits retry without waiting for batch expiration cron. | **IMPLEMENTED AND VERIFIED** (`Phase 5 (PAY-HIGH-01)` & PG concurrency suite) |
| **6** | Customer/system cancels, or branch rejects before pay | `Payment.cancel` blocks customer reopen if latest `CANCELLED` actor was not `CUSTOMER` (`payment.entity.ts:280-297`). Customer-cancelled payment can reopen if Order still eligible; branch-rejected Order is cancelled and ineligible. | **IMPLEMENTED AND VERIFIED** (`payment.entity.ts`, `payment.e2e-spec.ts`) |
| **7** | Automatic fallback selects secondary account | `GatewayRoutingPolicy.selectForAttempt` (`excludeMerchantAccountIds`) deterministically skips excluded/unhealthy/circuit-open accounts by health tier & ascending priority. | **IMPLEMENTED AND VERIFIED** (`gateway-routing.policy.ts`, `payment.e2e-spec.ts`) |
| **8** | Attempt 1 failed; no Attempt 2 yet; Attempt 1 settles late | `Payment.recordAttemptSucceeded` (`payment.entity.ts:532-579`) allows unsettled `PENDING`/`PROCESSING`/`FAILED`/`EXPIRED`/`CANCELLED` Payment; sets Attempt 1 `SUCCEEDED` (`lateSettlement=true`), Payment `SUCCEEDED`, syncs Order. | **IMPLEMENTED AND VERIFIED** (`Phase 3 (PAY-CRIT-02)`) |
| **9** | Attempt 1 failed; Attempt 2 is `CREATED`/`PENDING`/`AWAITING_CUSTOMER`; Attempt 1 settles late | `recordAttemptSucceeded` marks Attempt 1 `SUCCEEDED` (`lateSettlement=true`); cancels only unsent `CREATED` siblings (`line 561-567`), leaving in-flight Attempt 2 intact so dual capture can still be detected. | **IMPLEMENTED AND VERIFIED** (`Phase 3 (PAY-CRIT-02)`) |
| **10** | Two Attempts both settle at PSP (dual capture) | First winning Attempt sets `Payment.SUCCEEDED` & `payment_attempts_succeeded_payment_key`; second settled Attempt marks `EXCESS_SETTLED` (`line 485-530`) and emits `payment.excess_settled` without double-counting `orders.paymentStatus`. | **IMPLEMENTED AND VERIFIED** (`Scenario 5 & 6`, `Phase 3`) |
| **11** | Order cancelled by customer/branch concurrently with settlement | Canonical lock ordering (`orders` -> `payments`) serializes transactions; settlement reads locked cancelled Order snapshot and auto-creates `REQUESTED` refund under `CancelledOrderRefundPolicy` (requires manager approval). | **IMPLEMENTED AND VERIFIED** (`Scenario 1`, `Scenario 8 & 10`) |
| **12** | Two Refund requests race against remaining refundable balance | PostgreSQL `FOR UPDATE` on `Payment` + `RefundCapacityPolicy` + SQL `CHECK ("refundedAmountInToman" <= "payableAmountInToman")` prevent over-refunding. | **IMPLEMENTED AND VERIFIED** (`prisma-payment.integration.spec.ts`, `payment-remediation-concurrency.integration.spec.ts`) |
| **13** | Excess capture Refund vs standard Order Refund isolation | Two-Bucket model isolates `EXCESS_PAYMENT` refunds against `excessSettledAttempt.getRemainingExcessRefundableAmount()` (`payment.entity.ts:1074-1093`) independently of `Payment._refundedAmount`. | **IMPLEMENTED AND VERIFIED** (`Scenario 5 & 6`) |
| **14** | Worker crashes after Initiation Phase 1 (DB lease acquired, no PSP response persisted) | `PaymentInitiationOperation` lease expires; `PaymentReconciliationService` escalates attempt to `UNKNOWN` (`INITIATION_LEASE_EXPIRED`) and reconciles via gateway inquiry instead of blindly re-charging. | **IMPLEMENTED AND VERIFIED** (`Scenario 3 & 4`, `payment.commands.ts:1245-1271`) |
| **15** | Worker crashes after Refund Phase 1 (`APPROVED -> PROCESSING`) | `Refund.startExecution` (`refund.entity.ts:476-503`) stamps `nextReconcileAt` lease (`120s` default); `isStaleProcessing` finds stale `PROCESSING` refunds in Step 1/4 reconciliation and recovers safely via inquiry or escalates. | **IMPLEMENTED AND VERIFIED** (`Phase 6 (PAY-CRIT-03)`) |
| **16** | Process crashes after PSP Verify succeeds (Phase 2) before DB apply (Phase 3) | Durable `PaymentSettlementRecovery` row (`PENDING_APPLY`) is written; blocks unsafe new initiations (`PAY-CRIT-05`) until `PaymentReconciliationService` Step 0 applies settlement atomically. | **IMPLEMENTED AND VERIFIED** (`Phase 4 (PAY-CRIT-05)`, `Scenario 7`) |
| **17** | Replayed browser redirect token vs duplicate PSP signed webhook | Browser token (`eventKind === 'CALLBACK'`) checks payment expiry, active attempt state, and `PaymentCallbackInbox` single-use consumption (`400` on replay); signed webhooks (`WEBHOOK`) deduplicate idempotently via `PaymentCallbackInbox` (`200` if already processed). | **IMPLEMENTED AND VERIFIED** (`payment.commands.ts:1378-1436`, `payment.e2e-spec.ts`) |
| **18** | Attempt/Refund stuck in `UNKNOWN` across > `MAX_RECOVERY_ATTEMPTS` (8) | Escalates Attempt to `MANUAL_REVIEW_REQUIRED` (`payment.entity.ts:750-817`) and Refund to `MANUAL_ACTION_REQUIRED`, stopping automatic PSP polling loops while retaining safe late-recovery settlement path. | **IMPLEMENTED AND VERIFIED** (`Phase 9`) |
| **19** | Queue starvation: 55+ abandoned `AWAITING_CUSTOMER` checkouts ahead of `VERIFY_PENDING` | `PaymentReconciliationService` separates priority queues (`Step 2` prioritized `VERIFY_PENDING` / `INITIATION_PENDING` / `UNKNOWN` before `Step 3` `AWAITING_CUSTOMER`). | **IMPLEMENTED AND VERIFIED** (`Phase 7 (PAY-HIGH-02)`) |
| **20** | Deadlock (`P2010`/`TransactionWriteConflict`) during DB write | `PrismaTransactionRunner` (`prisma-transaction-runner.ts`) retries transient PG serialization/deadlock errors (`maxAttempts: 3`, exponential/jittered delay). | **IMPLEMENTED AND VERIFIED** (`prisma-transaction-runner.integration.spec.ts`) |

---

## 6. Guest Cart → Login → Checkout → Payment Journey Assessment

1. **Guest Cart Persistence (Section 3.1 — Backend Implemented & E2E Verified):** `CartActorResolver.resolveActor` (`cart-actor.resolver.ts:99-160`) reads Bearer/Cookie JWT first; otherwise authenticates the `httpOnly` `cart_guest_session` cookie (SHA-256 session token digest lookup in `cart_guest_sessions`) + `x-csrf-token` header validation on mutating guest requests (`cart_guest_csrf` cookie + `X-CSRF-Token` response header, `lines 185-215`). Guest carts persist in PostgreSQL (`carts`), survive browser refresh/restart, and enforce single-branch isolation (`cart.e2e-spec.ts:427`).
2. **Guest-to-Authenticated Transition (Section 3.2 — Explicit Client Action Required):** `IdentityAccessController.loginWithEmail` (`identity-access.controller.ts:112-130`) authenticates and sets `refresh_token`, returning tokens — **it does NOT invoke `GuestCartTransferService`**. Instead, the frontend/client must explicitly call `POST /cart/claim`, `POST /cart/merge`, or `POST /cart/replace` (`KEEP_CUSTOMER` or `USE_GUEST`) while still sending the guest session cookie (`guest-cart-transfer.service.ts:29-164`). Same-branch carts merge quantities; different-branch non-empty carts throw `CartBranchConflictResolutionRequiredError` (`cart.e2e-spec.ts:579, 636, 723`). **Minor test discrepancy observed:** `claim-guest-cart.handler.spec.ts:296` currently fails unit testing because the mock expects `'REPLACED'` on `guestCartSessionRepository.revoke`, whereas `ReplaceCartHandler` revokes with `'CLAIMED'`.
3. **Cart Repricing After Login (Section 3.3 — Verified):** Cart reads and checkout re-evaluate live Menu prices, Branch overrides, Coupon eligibility, and Campaigns via `PricingContextCartPricingAdapter` (`cart` & `pricing` & `order` E2E specs). If menu prices change between cart review and checkout, submitting stale `expectedFinalTotalInToman` returns `409 CONFLICT` (`OrderCheckoutPriceChangedError`) without consuming coupon quota (`order.e2e-spec.ts:897`).
4. **Checkout & Order Creation (Section 3.4 — Verified):** `POST /orders` requires authenticated customer, validates cart against live Pricing/Promotion quote (`PlaceOrderFromCartHandler`), supports `idempotencyKey` against duplicate submissions, atomically reserves/redeems single-use coupons, and persists immutable historical line items & financial snapshot on `Order` (`order.e2e-spec.ts:558, 783`).
5. **Payment After Login (Section 3.5 — Verified):** `POST /orders/:orderId/payments` requires authenticated customer JWT, verifies `order.customerId === actorUserId`, verifies Order eligibility (`PENDING` + `UNPAID` + `> 0`), uses server `orders.finalTotalInToman`, routes via `GatewayRoutingPolicy`, executes Fake Gateway redirect/callback + server-to-server `verify()`, and updates `orders.paymentStatus = 'PAID'` (`payment-pricing-flow.e2e-spec.ts:292`).
6. **Final Verdict (Section 3.6): `BLOCKED BY MISSING FRONTEND OR EXTERNAL DEPENDENCY`.** No Tarkhineh frontend codebase or browser environment exists in this workspace, so UI state persistence across login redirects, cookie/CSRF header propagation, user notification of 409 price deltas, and redirect UX are **not runtime-verified**. Moreover, even within backend tests, `cart.e2e-spec.ts`, `order.e2e-spec.ts`, and `payment-pricing-flow.e2e-spec.ts` validate segments independently rather than running one unbroken HTTP test from unauthenticated guest cart → login → claim → checkout → payment.

---

## 7. End-to-End Financial Integrity Assessment (`Menu → Gateway`)

- **End-to-End Toman Parity:** Verified in `test/e2e/payment/payment-pricing-flow.e2e-spec.ts:292` (Branch override `220,000` + base `50,000`, Coupon + Campaign stacking, Pricing Quote snapshot, Order `finalTotalInToman`, Payment `payableAmountInToman`, Fake Gateway initiation & verification amount, and Partial Refund).
- **Arithmetic & Type Safety:** Pricing, Order, and Payment exclusively use non-negative integer Toman wrapped in domain value objects (`PaymentMoney`, `OrderMoney`), persisted in PostgreSQL `BigInt`, with safe-integer bounds checks and zero floating-point money operations.
- **Anti-Tampering:** Gateway verification compares provider-returned amount and currency (`VerifyGatewayPaymentInput.expectedAmountInToman`, `expectedCurrency`) and rejects mismatches (`payment.commands.ts` / `PaymentSettlementService`). Zero-total (`0` Toman after 100% coupon/campaign discount) orders are explicitly blocked from online gateway initiation (`payment-pricing-flow.e2e-spec.ts:292`). *Note:* An Order reduced to `0` Toman currently stays `paymentStatus = UNPAID` with `paymentEligible = false`; free-order completion workflow (`OPEN-05`) is unresolved.
- **Gateway Fee Policy (`OPEN-12`):** Explicitly frozen at `0` in `PrismaOrderPaymentContractService:93` (`gatewayFeeAmountInToman = 0`). `Payment.reconstitute` (`payment.entity.ts:220-228`) and SQL check `payments_payable_sum_chk` already enforce `payableAmount = orderPayable + gatewayFee` for future adoption.

---

## 8. Real PSP Integration Readiness Assessment

Only `FakePaymentGatewayAdapter` exists in `src/contexts/payment/infrastructure/gateways/` and `PaymentModule` (`lines 183-201`) suppresses it whenever `NODE_ENV === 'production'` or `PAYMENT_ENABLE_FAKE_GATEWAY === 'false'`.

Inspected architectural constraints on `PaymentGatewayPort` (`payment-gateway.port.ts:1-192`) and runtime handlers reveal **5 concrete conditions before/during first real PSP Sandbox adapter (`OPEN-01`)**:

1. **Callback Resolution Couples to `attemptId` Hint (`ProcessPaymentCallbackHandler`, `payment.commands.ts:1316-1341`):** The handler requires `attemptId` in route param, `query.attemptId`, or `body.attemptId` *before* looking up the `MerchantAccount` and calling `adapter.validateCallback(...)`. Real Iranian PSP webhooks or POST callbacks often omit custom internal `attemptId` query parameters and transmit only provider references (`Authority`, `ResNum`, `RefNum`, `trackId`). A `findByProviderTransactionId` (or provider callback pre-parser) fallback is required without weakening tenant/signature checks.
2. **Missing Customer & Denomination Metadata on `InitiateGatewayPaymentInput` (`payment-gateway.port.ts:21-34`):** The port passes `{ attemptId, paymentId, orderId, organizationId, branchId, merchantAccountId, environment, amountInToman, currency, callbackUrl, callbackToken, credentials }`, omitting `customerPhone`, `customerEmail`, `orderNumber`, and an explicit Toman-to-Rial (`x10`) conversion policy (`OPEN-03`). Most real PSPs require payer mobile/email or Rial amounts.
3. **Lack of `redirectUrl` Scheme/Host Validation:** `PaymentAttempt.markAwaitingCustomer` validates only non-empty text (`payment-attempt.entity.ts:292`). A misconfigured or compromised external gateway response returning `javascript:` or an untrusted redirect host would be stored and returned to clients. Add strict HTTPS + configured provider host allowlisting for external adapters.
4. **Secret Provisioning & Rotation (`EnvPaymentSecretResolver`, `env-payment-secret.resolver.ts:40-258`):** Tenant namespacing (`PAYMENT_CREDENTIAL_ORG_<ORG>__<REF>__V<N>`) and `v1 -> v2` rotation work well in tests, and `requireExplicitTenantBinding` enforces JSON `organizationId` binding in production, **but** multi-tenant dynamic merchant onboarding via static OS environment variables is operationally brittle without Vault/KMS (`OPEN-10`).
5. **Untested Real-World Provider Behavior:** Timeout error classification (`UNKNOWN` vs `FAILED`), partial-refund support checks (`OPEN-15`), Inquiry vs Verify API divergence, and HMAC/IP-whitelist webhook signatures (`OPEN-11`) exist as port abstractions but have zero real-HTTP verification.

**Verdicts:**
- **Sandbox Integration:** **`READY WITH ARCHITECTURAL CONDITIONS`** (address items 1–3 cleanly alongside `OPEN-01` & `OPEN-03`).
- **Real-Money Transactions:** **`NOT READY FOR REAL-MONEY TRANSACTIONS`**.

---

## 9. Main-Branch Merge Readiness Assessment

Checking compatibility against `main` (`0fdfdd3`):

- **TypeScript & Build:** `npx tsc --noEmit --incremental false`, `npx tsc --noEmit --incremental false -p tsconfig.build.json`, and `npm run build` all pass cleanly (`exit 0`).
- **Prisma & Migrations:** `npx prisma validate` and `. ./.env.test && DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate status` (`40` migrations applied, up to date) pass (`exit 0`). All `10` new migrations cleanly add Payment objects and additive Order columns (`paymentStatus`, `paidAt`, `cancellationCategory`), with Payment remediation expand/contract migrations already paired.
- **Env Backward Compatibility:** All new `PAYMENT_*` vars in `src/config/env.schema.ts` are optional or have defaults (`PAYMENT_ENABLE_FAKE_GATEWAY` safely auto-disables in `NODE_ENV=production`). Existing apps/environments won't crash on missing `PAYMENT_*` vars.
- **Infrastructure Coupling (`AppModule` / `BullModule`):** `PaymentJobsScheduler` registers 3 BullMQ recurring queues on `onApplicationBootstrap`, which uses the global `BullModule` Redis connection already required on `main` by `Pricing`, `Promotion`, `Cart`, and `OutboundEmail`.
- **Direct Regression Introduced Since `main` (`4 commits`):** Adding `8` Payment permissions to `permission-catalog.ts` (`git diff main...HEAD`) broke `2` pre-existing `access-control` unit test files (`prisma/seed/access-control-seed.unit.spec.ts` and `src/contexts/access-control/domain/permissions/permission-catalog.unit.spec.ts`). Additionally, `12` other unit test files (`10` `menu` unit specs, `organization.spec.ts:164`, `claim-guest-cart.handler.spec.ts:296`) fail in full `npm test`, and `9` legacy integration test files fail under `.env.test` (`databaseName !== 'tarkhineh_db'`).

**Explicit Verdict:** **`READY TO MERGE WITH CONDITIONS`**
- **Must fix before merging:** Reconcile `permission-catalog.ts` / `access-control-seed.ts` test expectations (`2` files) and confirm/fix `claim-guest-cart.handler.spec.ts:296` (if introduced by checkout/cart diff on branch), so branch diffs introduce zero new CI failures.
- **Can remain backlog during dev (if already broken on `main` or tracked separately):** Pre-existing `menu` / `organization.spec.ts` failures and `databaseName === 'tarkhineh_db'` test harness standardization across older integration specs.
- **Must stay disabled in non-dev deploys after merge:** `FakePaymentGatewayAdapter` (`PAYMENT_ENABLE_FAKE_GATEWAY=false` / `NODE_ENV=production`) and live customer payment checkout UI until a real PSP adapter + outbox sink exist.

---

## 10. Security, Isolation, and Privacy Assessment

- **Cross-Tenant Credential Isolation (`PAY-CRIT-04`):** `MerchantAccount.credentialSecretRef` is globally unique (`merchant_accounts_credential_secret_ref_key`), `EnvPaymentSecretResolver` enforces tenant-scoped keys and `organizationId` JSON binding in production (`lines 159-172`), raw secrets/env names/refs never appear in `PaymentCredentialUnavailableError` or DTOs, and `payment.e2e-spec.ts:897` explicitly tests cross-tenant registration, probing (`credentialConfigured`), and usage prevention.
- **RBAC & Customer Ownership:** Customer endpoints verify authenticated user matches `Order.customerId` / `Payment.customerId`; organization and branch operations enforce `AccessControlPaymentAuthorizationAdapter` permissions; pino logs (`app.module.ts:88-100`) redact `credentialSecretRef`, `merchantKey`, `callbackSigningSecret`, `callbackToken`, `x-fake-signature`, `x-signature`, `apiKey`, `secret`, and auth headers/cookies.
- **Callback Security & Privacy:** `ProcessPaymentCallbackHandler` validates signatures/tokens, hashes tokens (never raw), redacts expired `redirectUrl`s in read models (`payment.e2e-spec.ts:817`), enforces dedicated dual-tier throttling (`payment.e2e-spec.ts:1133`), and rejects browser token replays (`CALLBACK` vs idempotent `WEBHOOK`).
- **Remaining Security Gaps:** Absence of HTTPS/domain allowlist on external gateway `redirectUrl`; reliance on env vars for multi-tenant secrets (`OPEN-10`); callback `attemptId` pre-lookup reveals attempt existence (`PaymentAttemptNotFoundError` 404 vs unified 400) before HMAC signature verification when no signature-first pre-filter exists.

---

## 11. Persistence, Migration, and Operational Reliability Assessment

- **Migration Safety:** Schema and `40` Prisma migrations are valid and clean (`migrate status` up to date). Financial `CHECK` constraints (`20270101142000`) and `ON DELETE RESTRICT` foreign keys (`20270101142100`) prevent negative balances, out-of-range refunds, or deletion of ledger history.
- **Reconciliation Engine (`PaymentReconciliationService`):** Uses priority ordering (`PENDING_APPLY` recoveries -> stale initiations -> `VERIFY_PENDING`/`INITIATION_PENDING` -> `AWAITING_CUSTOMER` -> stale `PROCESSING` refunds -> `UNKNOWN` refunds), batch size `50`, bounded retries (`MAX_RECOVERY_ATTEMPTS = 8`), and manual escalation states (`MANUAL_REVIEW_REQUIRED`, `MANUAL_ACTION_REQUIRED`).
- **Outbox Reliability (`PaymentOutboxDispatcherService`):** PostgreSQL `SKIP LOCKED` claims + `60s` lease recovery work cleanly across concurrent workers (`payment-jobs-worker.integration.spec.ts`), **but `PaymentModule` wires only `LocalLogPaymentOutboxSink`** (`payment.module.ts:240-241`). Outbox events are logged locally and marked acknowledged — **no external message broker, webhook dispatcher, or downstream analytics/accounting subscriber exists yet.**
- **Observability & Admin Operations:** Redacted metrics and admin inspection/retry/manual-completion endpoints exist and pass E2E (`payment.e2e-spec.ts:1159`), **but external alerting thresholds/dashboards (e.g., Prometheus/PagerDuty alerts for growing `MANUAL_REVIEW_REQUIRED`, `PENDING_APPLY`, or dead outbox queues) are not implemented.**

---

## 12. Verification Inventory and Test Evidence Summary

Every command below was executed directly against the audited baseline `cf733cf` in this session:

| Check | Exact Command | Outcome & Exact Counts | Notes / Scope |
| --- | --- | --- | --- |
| **Prisma Validate** | `npx prisma validate` | **PASS** (`exit 0`) | Schema valid |
| **Prisma Migrate Status** | `. ./.env.test && DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate status` | **PASS** (`exit 0`) | `40 migrations found`, DB up to date (`tarkhineh_test`) |
| **Full TypeScript Check** | `npx tsc --noEmit --incremental false` | **PASS** (`exit 0`) | Covers `src/` + `test/` |
| **Prod Build TypeCheck** | `npx tsc --noEmit --incremental false -p tsconfig.build.json` | **PASS** (`exit 0`) | Production config |
| **NestJS Build** | `npm run build` | **PASS** (`exit 0`) | `nest build` clean |
| **Linter** | `npm run lint` (`oxlint --type-aware src/ test/`) | **PASS** (`exit 0`) | `0` errors |
| **Full Repo Unit Suite** | `npm test` (`vitest run`) | **FAIL** (`exit 1`) | `14 failed \| 191 passed (205 files)`; `23 failed \| 2238 passed (2261 tests)`. Failures in `menu` (10), `access-control` (2), `organization.spec.ts` (1), `claim-guest-cart.handler.spec.ts` (1). |
| **Core Unit Subset** | `npx vitest run src/contexts/payment src/contexts/order src/contexts/pricing src/contexts/promotion` | **PASS** (`exit 0`) | **32 passed (32 files), 156 passed (156 tests)** |
| **Cart Unit Subset** | `npx vitest run src/contexts/cart` | **FAIL** (`exit 1`) | `1 failed \| 12 passed (13 files)`, `1 failed \| 66 passed (67 tests)` (`claim-guest-cart.handler.spec.ts:296` expects `'REPLACED'` vs `'CLAIMED'`) |
| **Full Repo Integration** | `npm run test:integration` | **FAIL** (`exit 1`) | `9 failed \| 24 passed \| 3 skipped (36 files)`; `141 passed \| 6 skipped \| 2 todo (149 tests)`. 9 failures are `identity-access`/`outbound-email`/`access-control` rejecting `tarkhineh_test` != `tarkhineh_db`; 3 skipped are Redis rate-limit specs. |
| **Core PG Integration** | `npx vitest run --config ./vitest.config.integration.ts test/integration/payment test/integration/order test/integration/cart test/integration/pricing test/integration/promotion` | **PASS** (`exit 0`) | **7 passed (7 files), 37 passed (37 tests)** (incl. 14 PG concurrency tests, SQL CHECK/RESTRICT tests, Outbox SKIP LOCKED worker test) |
| **Full Repo E2E Suite** | `npm run test:e2e` | **PASS** (`exit 0`) | **12 passed (12 files), 48 passed (48 tests)** against live PostgreSQL + Redis + BullMQ (`payment`, `payment-pricing-flow`, `order`, `cart`, `pricing`, `promotion`, `organization-management`, `identity-access`, `app`) |

**What was NOT verified:** Live frontend browser execution; real PSP HTTPS API / TLS / signature / settlement / refund calls; production KMS / secret rotation runbooks; multi-instance Kubernetes SIGKILL crash testing; external outbox event delivery beyond local structured logging.

---

## 13. Quantitative Maturity Scorecard (Scale 1–5)

| # | Dimension | Score | Evidence Summary |
| --- | --- | --- | --- |
| **1** | Domain Model & Invariants | **4.5 / 5** | Rich `Payment`, `PaymentAttempt`, `Refund`, Two-Bucket capacity, late/excess settlement state machine, strict value objects. |
| **2** | Financial Precision & Arithmetic | **4.5 / 5** | Integer Toman + `BigInt` persistence + server-only pricing/quote derivation; `OPEN-12` fee=0 & `OPEN-03` Rial scaling deferred. |
| **3** | Concurrency & Locking Safety | **4.5 / 5** | Canonical lock DAG (`orders -> payments -> ...`), partial unique indexes, PG `CHECK`s, `SKIP LOCKED`, 14 PG concurrency tests passing. |
| **4** | Idempotency & Replay Protection | **4.5 / 5** | Per-org initiation ops + fingerprints + lease recovery + callback inbox dedup + one-time browser callback token check. |
| **5** | Order–Payment–Pricing Integration | **4.0 / 5** | Clean `OrderPaymentContractModule` boundary, `FOR UPDATE` sync, `BRANCH_REJECTED` refunds; `OPEN-05`/`16` awaiting product sign-off. |
| **6** | Guest-to-Authenticated Shopping Flow | **3.0 / 5** | Backend Guest Cart + CSRF + claim/merge/replace all pass E2E, but login requires explicit client claim call and frontend does not exist locally. |
| **7** | Gateway Abstraction Readiness | **3.0 / 5** | Good clean `PaymentGatewayPort`, but lacks `providerTransactionId` callback fallback, customer phone/email, unit scaling (`OPEN-03`), redirect URL allowlist. |
| **8** | Real PSP Implementation Maturity | **1.0 / 5** | Only `FakePaymentGatewayAdapter` implemented; zero real PSP adapter code or sandbox traffic. |
| **9** | Settlement & Recovery Reliability | **4.5 / 5** | Durable `PaymentSettlementRecovery`, late-settlement recovery, excess-settlement tracking, bounded retries & escalation verified in PG. |
| **10** | Refund Lifecycle & Policy Safety | **4.0 / 5** | Approval gate, crash-recoverable `PROCESSING`, Two-Bucket isolation, manual override; `OPEN-05`/`15`/`16` product rules still provisional. |
| **11** | Tenant & Secret Security | **4.0 / 5** | Strict cross-tenant credential ref binding, global ref uniqueness, log redaction, E2E negative tests; env vars still limit dynamic KMS (`OPEN-10`). |
| **12** | Callback & Webhook Security | **3.5 / 5** | Dual throttling, inbox dedup, token expiry/redaction verified; pre-validation `attemptId` lookup & real HMAC verification need live PSP. |
| **13** | Reconciliation & Background Workers | **4.0 / 5** | Anti-starvation queues, BullMQ recurring schedulers, lease recovery, `SKIP LOCKED` verified; alerting/monitoring integrations missing. |
| **14** | Outbox & Event Integration | **2.5 / 5** | Transactional enqueue + `SKIP LOCKED` dispatcher are solid, but only `LocalLogPaymentOutboxSink` is implemented (no external broker). |
| **15** | Test Verification & Repo Hygiene | **3.5 / 5** | Payment/Order E2E & PG integration are exemplary; full `npm test` (14 failing specs incl. 2 `access-control` regressions) & `test:integration` (9 DB-guard failures) need cleanup. |

---

## 14. Risk Register

| Risk ID | Severity | Title | Realistic Failure Scenario & Impact | Evidence / Location |
| --- | --- | --- | --- | --- |
| **RISK-01** | **CRITICAL** | **No Real PSP Adapter or Sandbox Integration** | Enabling Payment in `NODE_ENV=production` immediately fails all checkouts because `FakePaymentGatewayAdapter` is unregistered and no real PSP adapter exists (`OPEN-01`). | `payment.module.ts:183-201` |
| **RISK-02** | **HIGH** | **Callback Lookup Requires `attemptId` Before Signature Verification** | Real PSP callbacks/webhooks that only pass PSP transaction references (omitting query `attemptId`) are rejected with `PaymentCallbackInvalidError` before hitting `validateCallback` (causing missed settlements until background reconciliation polls); unauthenticated callers can also probe attempt existence (`404` vs `400`). | `payment.commands.ts:1316-1341` |
| **RISK-03** | **HIGH** | **Permission Catalog Addition Broke 2 `access-control` Unit Specs + `claim-guest-cart` Failure** | Merging `payment` to `main` causes CI `npm test` to fail on `access-control` permission catalog counts (regressed on this branch) plus 12 other unit specs (`claim-guest-cart.handler.spec.ts:296`, `menu`, `organization`). | `npm test` (`14 failed` files), `git diff main...HEAD` |
| **RISK-04** | **HIGH** | **Gateway `redirectUrl` Lacks HTTPS / Allowlist Validation** | A misconfigured or compromised external gateway response could return a non-HTTPS or phishing `redirectUrl` that gets stored and returned to customers. | `payment-attempt.entity.ts:292-306` |
| **RISK-05** | **HIGH** | **Outbox Delivers Only to Structured Logs (`LOCAL_LOG_V1`)** | External accounting, analytics, or notification consumers expecting reliable async `payment.succeeded` / `refund.succeeded` domain events receive nothing despite DB outbox tables marking events processed. | `payment-outbox-dispatcher.service.ts:26-56` |
| **RISK-06** | **MEDIUM** | **Client Must Explicitly Call `/cart/claim` After `/auth/login/email`** | If the frontend redirects after login without explicitly invoking `/cart/claim` / `merge` / `replace`, guest cart items appear abandoned/lost to the user. | `identity-access.controller.ts:112-130`, `guest-cart-transfer.service.ts` |
| **RISK-07** | **MEDIUM** | **Gateway Port Missing Customer Contact / Order Metadata & Rial Conversion** | Implementing Iranian PSPs (`OPEN-03` Toman->Rial `x10`, payer phone/email, orderNumber) will require changing `InitiateGatewayPaymentInput` during real adapter onboarding. | `payment-gateway.port.ts:21-34` |
| **RISK-08** | **MEDIUM** | **16 Open Product/Security Decisions (`OPEN-01..16`) & `OPEN-05/16` Defaults** | Provisional `BRANCH_REJECTED` full-refund & `CUSTOMER_REQUESTED` late-settlement refund creation run with review metadata; unratified fees (`OPEN-12 = 0`) and health routing weights (`OPEN-09`). | `ARCHITECTURAL-DECISIONS.md:413-434` |
| **RISK-09** | **LOW** | **Integration Test Harness Split (`tarkhineh_db` vs `tarkhineh_test`)** | `npm run test:integration` exits `1` across full repository due to 9 legacy specs enforcing `tarkhineh_db` while `.env.test` targets `tarkhineh_test`. | `task-2135` output (`1078-1197`) |

---

## 15. Explicit Capability Classification Matrix

| Capability | Classification | Evidence |
| --- | --- | --- |
| Authoritative server-side Order amount & eligibility locking | `IMPLEMENTED AND VERIFIED` | `PrismaOrderPaymentContractService`, `payment-pricing-flow.e2e-spec.ts` |
| 1-Payment-per-Order & multi-attempt retry / reopen overdue `PENDING` | `IMPLEMENTED AND VERIFIED` | `payments_order_key`, `Payment.reopenForNewAttempt`, `Phase 5` PG test |
| Late verified settlement & dual-capture `EXCESS_SETTLED` tracking | `IMPLEMENTED AND VERIFIED` | `Payment.recordAttemptSucceeded`, `Phase 3` & `Scenario 5 & 6` PG tests |
| Durable settlement recovery blocking unsafe concurrent initiations | `IMPLEMENTED AND VERIFIED` | `PaymentSettlementRecovery`, `Phase 4 (PAY-CRIT-05)` PG test |
| Crash-recoverable `PROCESSING` Refund + Two-Bucket capacity isolation | `IMPLEMENTED AND VERIFIED` | `Refund.startExecution`, `Phase 6 (PAY-CRIT-03)`, `Scenario 5 & 6` PG tests |
| Bounded `UNKNOWN` reconciliation + anti-starvation + manual escalation | `IMPLEMENTED AND VERIFIED` | `PaymentReconciliationService`, `Phase 7` & `Phase 9` PG tests |
| Cross-tenant credential isolation + v1/v2 credential rotation | `IMPLEMENTED AND VERIFIED` | `EnvPaymentSecretResolver`, `Phase 10`, `payment.e2e-spec.ts:897` |
| SQL financial `CHECK`s, partial unique indexes & `ON DELETE RESTRICT` | `IMPLEMENTED AND VERIFIED` | `20270101142000`, `20270101142100`, `prisma-payment.integration.spec.ts` |
| Guest Cart persistence, CSRF, & explicit Claim/Merge/Replace endpoints | `IMPLEMENTED AND VERIFIED` | `cart.e2e-spec.ts` (`claim-guest-cart.handler.spec.ts:296` mock stale) |
| Full E2E `Menu -> Cart -> Pricing -> Order -> Payment -> FakeGateway` | `IMPLEMENTED AND VERIFIED` | `payment-pricing-flow.e2e-spec.ts:292` (with Fake Gateway) |
| Outbox `SKIP LOCKED` worker claim & lease recovery (to local log sink) | `IMPLEMENTED AND VERIFIED` | `payment-jobs-worker.integration.spec.ts` |
| External message broker / real event publishing from Outbox | `NOT IMPLEMENTED` | Only `LocalLogPaymentOutboxSink` wired (`payment.module.ts:240`) |
| Real PSP Sandbox / Production adapter & real-provider webhook HMAC | `NOT IMPLEMENTED` | Only `FakePaymentGatewayAdapter` exists |
| Callback lookup by `providerTransactionId` & `redirectUrl` allowlisting | `NOT IMPLEMENTED` | Pre-validation `attemptId` required (`payment.commands.ts:1316-1329`) |
| External KMS/Vault dynamic merchant secrets & production rotation | `PARTIALLY IMPLEMENTED` | `EnvPaymentSecretResolver` works via env vars (`OPEN-10`) |
| Full browser `Guest Cart -> Login -> Checkout -> Payment` journey | `BLOCKED BY MISSING FRONTEND OR EXTERNAL DEPENDENCY` | Frontend repo absent; no single backend E2E spans auth+cart+order+pay |
| PSP provider selection, Rial conversion, fee formula, branch-reject refund policy | `BLOCKED BY BUSINESS DECISION` | `OPEN-01`, `OPEN-03`, `OPEN-05`, `OPEN-12`, `OPEN-16` |

---

## 16. Unresolved Business Decisions and External Dependencies

Recorded in `docs/architecture/payment/pre-implementation/ARCHITECTURAL-DECISIONS.md:413-434` (`OPEN-04/07/13` retired cleanly with online-only V1 scope):

- **PSP & Integration Blocking Decisions:** `OPEN-01` (first real gateway provider), `OPEN-03` (provider Toman vs Rial denomination/scaling), `OPEN-10` (production secret provisioning/KMS rotation), `OPEN-11` (provider webhook HMAC/signature/replay contract), `OPEN-15` (partial refund provider API capabilities).
- **Commercial / Product Decisions:** `OPEN-02` (branch acquiring eligibility under central org merchant), `OPEN-05` (exact payable Order states, automatic Order confirmation vs staff acceptance, customer-cancelled late settlement refund rules, zero-total `0` Toman completion path), `OPEN-06` (timeout window & retroactive config semantics), `OPEN-08` (gateway list exposure subset), `OPEN-09` (note: implementation currently enforces health tier -> circuit-open -> ascending numeric priority -> `merchantAccountId` tie-breaking in `gateway-routing.policy.ts:46`), `OPEN-12` (gateway fee formula/legality — hardcoded `0`), `OPEN-14` (manual refund/escalation operational UX), `OPEN-16` (branch-rejection refund full vs partial — provisional full remaining refundable amount).

---

## 17. Prioritized Recommendations

### Tier 1 — Must Do Before Merging `payment` into `main`
1. Update the 2 `access-control` permission unit test files broken by adding Payment permissions (`prisma/seed/access-control-seed.unit.spec.ts`, `permission-catalog.unit.spec.ts`) and resolve/confirm `claim-guest-cart.handler.spec.ts:296` (`'REPLACED'` vs `'CLAIMED'`).
2. Triage the remaining 11 pre-existing failing `menu`/`organization` unit specs and standardize `.env.test` (`tarkhineh_db` vs `tarkhineh_test`) or CI database config so branch CI status is unambiguous.

### Tier 2 — Must Do Before / At Start of Real PSP Sandbox Integration
3. Decide `OPEN-01` (target first PSP) and `OPEN-03` (Toman-to-Rial unit conversion rule).
4. Add `providerTransactionId` fallback resolution to `ProcessPaymentCallbackHandler` (and optionally adapter-parsed lookup hints) so callbacks omitting custom `attemptId` route cleanly and safely without pre-auth existence probing.
5. Extend `InitiateGatewayPaymentInput` with optional customer contact metadata (`phone`/`email`), `orderNumber`, and currency/minor-unit expectations, and add strict HTTPS + host allowlisting for external gateway `redirectUrl` responses.

### Tier 3 — Must Do Before Real-Money Pilot / Production
6. Implement, sandbox-test, and chaos-test the chosen real PSP adapter (Initiation, Verify, Inquiry, Webhook HMAC/IP verification, Refund/Partial Refund, Error Mapping).
7. Replace `EnvPaymentSecretResolver` env-only storage with KMS/Vault-backed dynamic secret resolution + rotation (`OPEN-10`).
8. Wire a real `PAYMENT_OUTBOX_SINK_PORT` adapter (event bus / webhook dispatcher) + alerting for `MANUAL_REVIEW_REQUIRED`, `PENDING_APPLY`, dead outbox events, and circuit-open merchant accounts.
9. Ratify `OPEN-05`, `OPEN-12`, `OPEN-14`, `OPEN-15`, `OPEN-16` with product/finance stakeholders and verify full browser `Guest Cart -> Login -> /cart/claim -> Checkout -> Payment` once the frontend repository is integrated.

---

## 18. Final Verdicts (Three Separate Levels)

- **Level A — Development Integration (`main` branch merge):** **`READY TO MERGE WITH CONDITIONS`**  
  Core architecture, migrations, build, lint, and all 12 E2E suites are clean; sync the 2 regressed `access-control` unit specs (+ `claim-guest-cart` spec), keep `FakePaymentGatewayAdapter` strictly non-production, and preserve `OPEN-*` feature boundaries.
- **Level B — Real PSP Sandbox Integration:** **`READY WITH ARCHITECTURAL CONDITIONS`**  
  The domain & application ports cleanly decouple payment orchestration, but `ProcessPaymentCallbackHandler` `attemptId` coupling, `InitiateGatewayPaymentInput` metadata/unit scaling, `redirectUrl` allowlisting, and `OPEN-01`/`OPEN-03` must be addressed alongside the first adapter.
- **Level C — Real-Money Pilot / Production:** **`NOT READY`**  
  No real PSP adapter, no sandbox/live HTTP verification, log-only Outbox, env-based secret storage (`OPEN-10`), missing operator/alerting tooling, unverified frontend checkout UX, and unresolved commercial policies (`OPEN-05/12/16`) prohibit live customer money today.

---

## 19. Immediate Next Actions

1. Fix `permission-catalog.unit.spec.ts`, `access-control-seed.unit.spec.ts`, and `claim-guest-cart.handler.spec.ts:296`, then re-run `npm test`.
2. Add an integrated E2E spec covering `Guest Cart -> /auth/login/email -> /cart/claim -> /orders -> /orders/:id/payments -> FakeGateway` to close the single-chain backend gap while frontend is separate.
3. Merge `payment` into `main` once Tier 1 CI conditions pass.
4. Convene product/ops sign-off on `OPEN-01`, `OPEN-03`, `OPEN-05`, `OPEN-10`, `OPEN-11`, `OPEN-12`, `OPEN-15`, and `OPEN-16`, then kick off the dedicated Real PSP Sandbox Adapter phase with the 3 Tier-2 port/callback improvements.
