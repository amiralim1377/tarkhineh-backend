# Payment Bounded Context — Architectural Decisions

**Project:** Tarkhineh  
**Context:** `src/contexts/payment`  
**Purpose:** Record decisions an AI implementation agent must preserve, proposals requiring ratification, and unresolved business/provider choices.  
**Status:** Pre-implementation decision log  
**Version:** 0.1-draft

---

## How to use this document

- **ACCEPTED** means explicitly selected by the product owner in planning conversations. The implementation agent MUST preserve it.
- **PROPOSED** means a recommended technical baseline. The agent must validate it against current repository contracts and obtain approval before making an irreversible business decision.
- **OPEN** means no decision has been made. The agent MUST NOT silently choose a value.
- When a decision changes, add a new ADR or update this entry with date, rationale, consequences, and migration impact. Do not silently rewrite history.

## ADR-001 — Support multiple payment gateway providers

**Status:** ACCEPTED

**Decision**  
Payment V1 must support multiple gateway providers at the same time. The core Payment domain/application must not be coupled to one provider or import a provider SDK.

**Rationale**

- Tarkhineh may use more than one provider.
- Provider availability, commercial terms, and branch-level agreements may differ.
- Additional providers should be added through Infrastructure adapters rather than rewriting Payment use cases.

**Consequences**

- Define a provider-neutral gateway port.
- Add a registry/resolver that maps a typed provider identifier to an adapter.
- Normalize provider-specific results at the adapter boundary.
- Keep provider-specific callback rules, amount units, API fields, and error mappings inside each adapter.

## ADR-002 — Support both customer-selected and automatic gateway routing

**Status:** ACCEPTED

**Decision**  
The system must support both:

- customer selects one allowed gateway option; and
- server automatically selects one eligible gateway using routing policy.

**Rationale**  
Different organizations may want to expose choices to customers or let the system decide.

**Consequences**

- Routing policy must express allowed selection modes.
- A query must return only safe, eligible customer-selectable options.
- A submitted option must be revalidated server-side.
- Automatic routing must be deterministic and auditable.
- One PaymentAttempt uses one selected Merchant Account/provider; `BOTH` does not mean one attempt is sent to multiple providers.

## ADR-003 — Configure payment at Organization and Branch levels

**Status:** ACCEPTED

**Decision**  
Payment accounts/routing configuration must be supportable at both Organization and Branch scope.

**Rationale**  
Tarkhineh is multi-organization and multi-branch. Some organizations may centralize acceptance; others may have branch-specific merchant accounts.

**Consequences**

- Merchant Account ownership must distinguish `ORGANIZATION` and `BRANCH`.
- Branch-owned accounts must be restricted to their exact branch.
- Organization-owned account usage by branches must also comply with provider contract and Organization policy.
- All reads/writes must be tenant-scoped and authorized.

## ADR-004 — Branch payment configuration supports INHERIT and OVERRIDE

**Status:** ACCEPTED

**Decision**  
A branch can either inherit effective Organization payment routing or use its own override configuration.

**Rationale**  
This provides a default central configuration while permitting independent branches.

**Consequences**

- Branch configuration needs an explicit mode: `INHERIT` or `OVERRIDE`.
- `INHERIT` resolves Organization policy at use time (unless a deliberate snapshot/version policy is approved).
- `OVERRIDE` replaces the inherited routing entries; it does not silently merge them.
- Empty or invalid override must fail closed rather than silently fall back to Organization configuration.
- Existing attempts remain pinned to the selected account even if configuration later changes.

## ADR-005 — Gateway Provider and Merchant Account are separate concepts

**Status:** ACCEPTED AS ARCHITECTURAL BASELINE

**Decision**  
A provider represents the external service/API; a Merchant Account represents one acceptance account/credential set registered with that provider.

**Rationale**

- One provider can issue multiple merchant accounts.
- Organization and Branch accounts can use the same provider with different credentials and permissions.
- Routing selects an account, not merely a provider name.

**Consequences**

- `provider` is a typed identifier.
- `MerchantAccount` has its own identity, owner scope, environment, status, and secret reference.
- PaymentAttempt stores the selected `merchantAccountId` and provider.
- A provider adapter may receive a resolved secret at call time through a secret resolver; secrets must not be stored in Domain entities or returned to clients.

## ADR-006 — Use a provider-neutral Gateway Port and Infrastructure adapters

**Status:** PROPOSED — APPROVE DURING DESIGN REVIEW

**Decision**  
Application defines a neutral contract for initiate, verify, inquire, and refund operations. Each provider has a separate Infrastructure adapter.

**Rationale**

- Keeps external API differences outside the domain.
- Allows Fake/Sandbox adapters and adapter contract tests.
- Prevents provider-specific request/response types from leaking into use cases.

**Consequences**

- The contract must represent unsupported capabilities and ambiguous outcomes explicitly.
- Registry lookup must fail explicitly when an adapter is missing.
- Adapter behavior must be derived from official provider documentation, not guessed.

## ADR-007 — Payment amount comes from trusted Order/Quote data, not the client

**Status:** PROPOSED — SECURITY BASELINE; RATIFY WITH ORDER CONTRACT

**Decision**  
The client must not set the authoritative amount. Payment obtains amount, currency, order identity, branch, organization, and quote identity from a trusted server-side Order contract.

**Rationale**  
Prevents amount tampering and ensures Payment charges the amount calculated by Pricing and accepted by Order.

**Consequences**

- Request DTO should not expose an authoritative `amount` field.
- If amount is present for display/debug only, the server ignores it for charging or rejects it.
- Payment stores the Price Quote/order version used for the obligation.
- Any repricing requires an explicit cancel/expire/new-payment path, not silent mutation.

## ADR-008 — Never hold a database transaction open during gateway HTTP calls

**Status:** PROPOSED — TECHNICAL BASELINE

**Decision**  
Persist the local intent/attempt in a short transaction, commit, call the provider, then persist the normalized result in another short transaction.

**Rationale**

- External calls have unpredictable latency and failure modes.
- Long-running transactions increase lock contention and connection use.
- A process may stop between provider call and local result persistence.

**Consequences**

- The workflow needs idempotency, recoverable attempt states, and reconciliation.
- Network failures must be modeled as unknown when the provider may have received the request.
- No callback or worker may assume an uncommitted local intent exists.

## ADR-009 — Browser callback is not proof of payment

**Status:** PROPOSED — SECURITY BASELINE

**Decision**  
A redirect/callback from the customer's browser must trigger server-side verification or provider inquiry; it must not directly mark Payment successful.

**Rationale**  
Browser parameters can be forged, replayed, or returned without a completed capture.

**Consequences**

- Verify provider transaction ID, Merchant Account, amount, currency/unit, and expected state.
- Validate callback signature/token when the provider supports it.
- Keep provider-specific rules in its adapter.
- Duplicate and contradictory callbacks must be handled idempotently.

## ADR-010 — PaymentAttempt records each provider attempt and pins its route

**Status:** PROPOSED — DOMAIN BASELINE

**Decision**  
A Payment may have multiple attempts. Each attempt uses exactly one Merchant Account/provider and preserves its own provider references and state.

**Rationale**

- Customers may retry after a definitive failure.
- The system needs audit history.
- Routing policy may change, but historical attempts must remain attributable to the account/provider used.

**Consequences**

- Do not overwrite failed attempt data when retrying.
- Do not change provider/account on an existing attempt.
- Do not create a new provider attempt while a previous one has unresolved `UNKNOWN` outcome unless inquiry establishes that no charge occurred.

## ADR-011 — Unknown provider outcome is distinct from failure

**Status:** PROPOSED — SAFETY BASELINE

**Decision**  
Timeouts and ambiguous provider responses must be represented as `UNKNOWN`/reconciliation-required, not as definitive `FAILED`.

**Rationale**  
The provider may have charged the customer even if Tarkhineh did not receive the response.

**Consequences**

- Retry/failover is blocked until inquiry/verification resolves the outcome or an explicit risk policy is approved.
- Reconciliation jobs must be observable and retry-safe.
- Unknown refunds also reserve refundable capacity until resolved.

## ADR-012 — Use durable idempotency for all money-moving flows

**Status:** PROPOSED — REQUIRED BEFORE PRODUCTION

**Decision**  
Initiation, callback/webhook processing, verification, refunds, and integration event consumption must be idempotent.

**Rationale**  
Networks and message brokers deliver duplicates; clients retry; providers may resend notifications.

**Consequences**

- Persist scoped idempotency keys and request fingerprints.
- Same key + same logical request returns the original result.
- Same key + different request returns an idempotency conflict.
- Enforce provider reference/event uniqueness where supported.
- Use transactional outbox/inbox or equivalent durable deduplication.

## ADR-013 — Payment and Order have independent lifecycles

**Status:** PROPOSED — DOMAIN BOUNDARY

**Decision**  
Payment records financial outcome; Order owns order lifecycle. A successful payment does not automatically mean the Branch accepted the order.

**Rationale**  
An order can be paid but still await operational acceptance; a failed payment does not automatically define every Order cancellation policy.

**Consequences**

- Payment communicates through an integration contract/event.
- Order applies its own state transition.
- Payment must not directly update Order tables or entities.
- Exact post-payment Order transition must be aligned with current Order lifecycle.

## ADR-014 — Toman is the proposed V1 domain denomination; adapters own provider conversion

**Status:** PROPOSED — CONFIRM WITH ORDER AND FIRST PROVIDER

**Decision**  
Use integer Toman in Payment domain if this matches the canonical Order/Price Quote contract. Each provider adapter explicitly converts to the denomination required by that provider.

**Rationale**  
Tarkhineh's Promotion/Pricing domain already uses Toman, while provider APIs may differ.

**Consequences**

- Never use floating-point money.
- Never assume providers share the same denomination or rounding behavior.
- Conversion must have exact tests and derive from current provider docs.

## ADR-015 — Refund is an independently tracked lifecycle

**Status:** PROPOSED — DOMAIN BASELINE

**Decision**  
Represent each refund request as a separate Refund record; do not rewrite a successful PaymentAttempt into a failed state.

**Rationale**

- Partial and multiple refunds require an audit trail.
- Provider refund operations may be asynchronous or ambiguous.
- Refund capacity must be protected under concurrency.

**Consequences**

- Track requested, processing, success, failure, and unknown outcomes.
- Enforce total successful + reserved/unknown refund amount not exceeding captured amount.
- Check provider partial/full refund capabilities.

## ADR-016 — Secrets are references, not Domain data

**Status:** PROPOSED — SECURITY BASELINE

**Decision**  
Merchant Account stores a secret reference (`credentialSecretRef`), not plaintext credentials. An infrastructure secret resolver retrieves credentials at operation time.

**Rationale**
Reduces exposure in database reads, logs, API responses, and Domain objects.

**Consequences**

- Secret storage implementation depends on deployment environment and is still open.
- Local development may use a safe local adapter/environment variables, but must not commit credentials.
- Read DTOs omit secret reference and secret values.

---

# Open decisions requiring product/provider input

| ID      | Question                                                                        | Why it matters                                                          | Blocks                   |
| ------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------ |
| OPEN-01 | Which provider is first for production?                                         | Determines API, callback, verify, inquiry, refund and sandbox behavior. | First real adapter       |
| OPEN-02 | Are Organization Merchant Accounts contractually usable by all branches?        | Software inheritance is not proof of acquiring authorization.           | Account routing          |
| OPEN-03 | Is V1 Toman-only?                                                               | Determines Money and adapter conversions.                               | Final money schema       |
| OPEN-04 | One full payment per Order, retries as Attempts, or split/partial tender?       | Changes Payment cardinality and state model.                            | Payment aggregate/schema |
| OPEN-05 | What exact Order state becomes payable and what happens after Payment succeeds? | Prevents Payment from assuming Order lifecycle behavior.                | Order integration        |
| OPEN-06 | Who owns the payment deadline and what is its duration?                         | Expiration and quote validity.                                          | Expiration jobs          |
| OPEN-07 | Who may request/approve refunds and for what reasons?                           | Authorization and operational workflow.                                 | Refund commands          |
| OPEN-08 | Does customer choice expose all eligible accounts or a configured subset?       | Routing policy and UI contract.                                         | Gateway list query       |
| OPEN-09 | Does lower numeric priority win?                                                | Deterministic automatic routing.                                        | Routing policy           |
| OPEN-10 | Which secret manager is available in deployment?                                | Secure credential resolution.                                           | Production credentials   |
| OPEN-11 | Which callback/webhook security mechanism does the first provider use?          | Signature and replay validation.                                        | Production callback      |
| OPEN-12 | How are provider fees and settlement differences represented?                   | Customer price vs accounting.                                           | Financial reporting      |
| OPEN-13 | Are cash, pay-on-delivery, wallet, or offline methods in V1?                    | Defines Payment scope.                                                  | Payment methods          |
| OPEN-14 | Can one order have more than one successful payment source?                     | Refund and reconciliation semantics.                                    | Settlement model         |

## Change log

- `0.1-draft`: Initial decisions based on the selected Multi-Gateway requirements: multiple providers; customer and automatic routing; Organization/Branch configuration; Branch inherit/override.
