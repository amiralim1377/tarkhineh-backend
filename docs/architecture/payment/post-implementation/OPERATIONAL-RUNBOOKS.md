# Payment Context Operational Runbooks & Alerting Reference

> **Scope Restriction:** All gateway workflows documented here currently operate against `FakePaymentGatewayAdapter`. Production PSP adapter implementation, provider sandbox/live credentials, and deployment infrastructure configuration remain deferred to a separate future project.

---

## 1. Operational Telemetry & Health Checks

### Infrastructure Health
- `GET /health/live`: Process liveness probe.
- `GET /health/ready`: Verifies PostgreSQL (`SELECT 1`) and Redis throttler connectivity.

### Organization Payment Operational Metrics
- `GET /organizations/:organizationId/payment-operations/metrics` (`ORGANIZATION_PAYMENTS_READ`)
  - Returns without secrets/PII:
    - `payments`: `last24hTotal`, `last24hSucceeded`, `last24hFailed`, `activePendingOrProcessing`, `requiresReconciliation`
    - `attempts`: `initiationPendingStale`, `verifyPendingStale`, `unknown`, `manualReviewRequired`
    - `settlementRecoveries`: `pendingApply`, `manualReviewRequired`, `oldestPendingAgeSeconds`
    - `refunds`: `processingStale`, `unknown`, `manualActionRequired`, `oldestUnresolvedAgeSeconds`
    - `callbacks`: `retryableFailed`, `repeatedlyFailing`
    - `outbox`: `pending`, `retryableFailure`, `dead`, `localLogAcknowledged`, `published`
    - `gateways`: per-account `healthStatus`, `consecutiveFailures`, `consecutiveSuccesses`, `lastFailureCode`, `circuitOpenUntil`
    - `queues`: BullMQ `waiting`/`active`/`delayed`/`failed` counts for `payment-reconciliation`, `payment-expiration`, and `payment-outbox`

---

## 2. Alert Thresholds (Derived from Runtime Configuration)

| Signal | Source / Metric | Warning / Critical Trigger | Operational Meaning |
|---|---|---|---|
| Stale `INITIATION_PENDING` / `VERIFY_PENDING` | `attempts.initiationPendingStale + attempts.verifyPendingStale` | Warning `>= 1`; Critical `>= 5` after `staleAttemptGraceSeconds` | Worker crash or gateway timeout awaiting inquiry |
| Unresolved `UNKNOWN` Attempt backlog | `attempts.unknown`, `payments.requiresReconciliation` | Warning `>= 1`; Critical if age `>= 10 * staleAttemptGraceSeconds` | Gateway ambiguity requiring automatic/manual inquiry |
| Manual Review Attempt or Settlement Recovery | `attempts.manualReviewRequired + settlementRecoveries.manualReviewRequired` | Critical `>= 1` | Auto-reconciliation exhausted (max 8 attempts); operator inquiry required |
| Settlement Recovery `PENDING_APPLY` | `settlementRecoveries.pendingApply` | Warning `>= 1`; Critical if age `>= 300s` | Provider captured funds but DB apply failed transiently |
| Stuck Refund (`PROCESSING` / `UNKNOWN` / `MANUAL_ACTION_REQUIRED`) | `refunds.processingStale`, `refunds.unknown`, `refunds.manualActionRequired` | Warning `>= 1` | Refund outcome uncertain or manual refund action needed |
| Failed / Dead Outbox or Callback Records | `outbox.dead + callbacks.repeatedlyFailing` | Warning `retryableFailure >= 5`; Critical `dead >= 1` | Event/callback delivery exhausted or repeatedly failing retries |
| Gateway Circuit Open / Unhealthy | `gateways[].healthStatus`, `circuitOpenUntil` | Warning `DEGRADED`; Critical `UNHEALTHY` | Consecutive gateway errors triggering circuit breaker |
| BullMQ Failed Jobs | `queues.*.failed` | Critical `>= 5` | Repeated background worker job failures |

---

## 3. Incident Recovery Procedures

### A. Settlement Recovery (`PENDING_APPLY` or `MANUAL_REVIEW_REQUIRED`)
1. Inspect: `GET /organizations/:organizationId/payment-operations/settlement-recoveries`.
2. Verify DB / Order dependency health (why DB apply previously failed).
3. Re-apply using persisted verified provider evidence (`ORGANIZATION_PAYMENTS_MANAGE`):
   `POST /organizations/:organizationId/payment-operations/settlement-recoveries/:recoveryId/retry` with `{ "reason": "..." }`.
4. **Safety Invariant:** This endpoint NEVER bypasses gateway verification; it only replays persisted gateway-verified settlement evidence into `Payment` and `Order`.

### B. Stuck `UNKNOWN` or `MANUAL_REVIEW_REQUIRED` Payment Attempt
1. Never blindly initiate a duplicate charge or mark unverified payment as `SUCCEEDED`.
2. Execute targeted inquiry for the exact historical Attempt (`ORGANIZATION_PAYMENTS_MANAGE`):
   `POST /organizations/:organizationId/payments/:paymentId/reconcile` with `{ "attemptId": "<attemptId>" }`.
3. If `FakePaymentGatewayAdapter` / PSP still returns `UNKNOWN`, escalate with PSP dashboard lookup before taking manual Order action.

### C. Stuck Refund (`PROCESSING`, `UNKNOWN`, `MANUAL_ACTION_REQUIRED`)
1. Inspect: `GET /organizations/:organizationId/payment-operations/stuck-refunds`.
2. Check refund details: `GET /organizations/:organizationId/refunds/:refundId`.
3. If retryable/unknown: trigger `POST /organizations/:organizationId/refunds/:refundId/retry`.
4. If provider lacks automated refund / exhausted inquiry (`MANUAL_ACTION_REQUIRED`):
   - Execute manual payout in bank/PSP portal and record reference:
     `POST /organizations/:organizationId/refunds/:refundId/complete-manual`
   - Or if confirmed rejected/invalid by PSP:
     `POST /organizations/:organizationId/refunds/:refundId/fail-manual` (releases reserved refund capacity).

### D. Dead or Retryable-Failed Outbox Event
1. Inspect: `GET /organizations/:organizationId/payment-operations/delivery-backlog`.
2. Requeue after fixing sink/worker (`ORGANIZATION_PAYMENTS_MANAGE`):
   `POST /organizations/:organizationId/payment-operations/outbox/:outboxId/requeue` with `{ "reason": "..." }`.
3. Note: With no external broker configured (`LOCAL_LOG_V1`), healthy events transition to `LOCAL_LOG_ACKNOWLEDGED` (`publishedAt = NULL`), not `PUBLISHED`.

### E. Unhealthy / Degraded Merchant Account
1. Check `gateways[]` in `.../payment-operations/metrics`.
2. Ensure secondary eligible account exists in `PaymentRoutingPolicy` for automatic fallback, or temporarily deactivate broken account:
   `POST /organizations/:organizationId/payment-accounts/:merchantAccountId/deactivate`.
