# Payment Bounded Context — Architectural Decisions

**Project:** Tarkhineh  
**Context:** `src/contexts/payment`  
**Purpose:** Record decisions an AI implementation agent must preserve, proposals requiring ratification, and unresolved business/provider choices.  
**Status:** Pre-implementation decision log  
**Version:** 0.4-online-only (2026-12-30)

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

## ADR-003 — Configure payment routing at Organization and Branch levels

**Status:** ACCEPTED

**Decision**  
Payment routing configuration is managed centrally by the Organization and may be inherited or overridden at Branch level. For V1, Merchant Accounts are Organization-owned; Branches do not register or own separate merchant credentials.

**Rationale**  
Tarkhineh needs branch-specific routing control while keeping provider contracts and merchant credentials centralized at the Organization level.

**Consequences**

- Merchant Accounts are owned by an Organization in V1; do not create Branch-owned Merchant Accounts unless the product owner approves a later scope change.
- Each configured gateway provider uses the Organization's centrally managed merchant account configuration. The number of accounts required per provider may follow provider constraints.
- Organization and Branch routing policies may differ. A Branch override selects/configures routing entries that reference eligible Organization-owned Merchant Accounts; it does not create a Branch-owned account.
- A Branch may use an Organization-owned account only when the provider agreement and Organization policy permit transactions for that Branch.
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

- A Gateway Provider identifies the external API; a Merchant Account identifies the Organization's acquiring/credential relationship with that provider.
- The product decision for V1 is centralized Organization ownership, not Branch-specific acquiring credentials.
- Routing selects an eligible centrally managed account, not merely a provider name.

**V1 ownership rule**

- Merchant Accounts are Organization-owned. Do not implement Branch-owned Merchant Accounts.
- Prefer one centrally managed account per Organization/provider pairing unless official provider/account constraints establish a concrete need for more than one.

**Consequences**

- `provider` is a typed identifier.
- `MerchantAccount` has its own identity, owner scope, environment, status, and secret reference.
- PaymentAttempt stores the selected `merchantAccountId` and provider.
- A provider adapter may receive a resolved secret at call time through a secret resolver; secrets must not be stored in Domain entities or returned to clients.

## ADR-006 — Use a provider-neutral Gateway Port and Infrastructure adapters

**Status:** ACCEPTED AS TECHNICAL BASELINE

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

**Status:** ACCEPTED AS TECHNICAL BASELINE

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

**Status:** ACCEPTED AS TECHNICAL BASELINE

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

**Status:** ACCEPTED AS TECHNICAL BASELINE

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

**Status:** ACCEPTED AS TECHNICAL BASELINE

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

**Status:** ACCEPTED AS TECHNICAL BASELINE

**Decision**  
Timeouts and ambiguous provider responses must be represented as `UNKNOWN`/reconciliation-required, not as definitive `FAILED`.

**Rationale**  
The provider may have charged the customer even if Tarkhineh did not receive the response.

**Consequences**

- Retry/failover is blocked until inquiry/verification resolves the outcome or an explicit risk policy is approved.
- Reconciliation jobs must be observable and retry-safe.
- Unknown refunds also reserve refundable capacity until resolved.

## ADR-012 — Use durable idempotency for all money-moving flows

**Status:** ACCEPTED AS TECHNICAL BASELINE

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

**Status:** ACCEPTED AS TECHNICAL BASELINE

**Decision**  
Payment records financial outcome; Order owns order lifecycle. A successful payment does not automatically mean the Branch accepted the order.

**Rationale**  
An order can be paid but still await operational acceptance; a failed payment does not automatically define every Order cancellation policy.

**Consequences**

- Payment communicates through an integration contract/event.
- Order applies its own state transition.
- Payment must not directly update Order tables or entities.
- Exact post-payment Order transition must be aligned with current Order lifecycle.

## ADR-014 — Use Toman as the V1 Payment domain denomination

**Status:** ACCEPTED

**Decision**  
Payment V1 uses integer Toman amounts. Provider adapters explicitly convert to the denomination required by each provider API.

**Rationale**  
The product owner selected Toman, which is also consistent with the existing Promotion/Pricing language in Tarkhineh.

**Consequences**

- Never use floating-point money.
- The trusted Order/Price Quote contract must be verified to use the same canonical Toman semantics.
- Never assume providers share the same denomination or rounding behavior.
- Conversion must have exact tests and derive from current official provider documentation.
- The first provider's unit conversion remains provider-specific and cannot be guessed.

## ADR-015 — Track refunds independently and support full and partial refunds

**Status:** ACCEPTED

**Decision**  
Refunds are independently tracked records. V1 supports both full and partial refunds. Every refund requires approval by an authorized Organization manager before the money-moving refund operation is submitted.

**Rationale**

- Full and partial refunds need an auditable lifecycle.
- Organization-level approval provides an explicit control over money leaving the business.
- Provider refund operations may be asynchronous or ambiguous.

**Consequences**

- Do not rewrite a successful Payment or PaymentAttempt into a failed state.
- Track requested, awaiting-approval, approved, processing, succeeded, failed, and unknown outcomes as appropriate to repository conventions.
- Enforce total successful plus reserved/unknown refund amount not exceeding the successfully settled amount.
- Check provider full/partial refund capabilities before execution.
- Refund requests must retain the original provider, Merchant Account, and successful PaymentAttempt references so refunds can be submitted and reconciled against the original transaction.

## ADR-016 — Resolve merchant credentials from environment variables in V1

**Status:** ACCEPTED — WITH PRODUCTION RISK

**Decision**  
V1 uses environment variables as the selected secret source. Merchant Account records may store a logical environment-variable reference/key, but MUST NOT store the credential value. An infrastructure `PaymentSecretResolverPort` resolves the variable at runtime.

**Rationale**  
The product owner selected Environment Variables for secret storage.

**Consequences**

- Never commit credential values to source control. Local `.env` files must be excluded from version control.
- Never expose environment-variable names, secret references, or secret values through public/read APIs or logs.
- Provider credentials are injected into the running process and resolved only at the Infrastructure boundary.
- This choice has an operational limitation for dynamically managed multi-Organization/multi-provider accounts: adding or rotating an account credential may require deployment/environment configuration changes.
- Do not silently replace this accepted choice with a secret manager. Document the production risk and revisit it explicitly before production scale if environment-variable management becomes impractical.

---



## ADR-018 — Order is paid only after full settlement

**Status:** ACCEPTED

**Decision**  
A Payment is successful only after the selected gateway provider has been verified to have settled the full payable amount for the Order. A pending, partial, failed, or unknown provider outcome does not mark the Order as paid.

**Consequences**

- Do not emit `PaymentSucceeded` until full settlement of the payable amount is confirmed server-to-server.
- A provider callback or browser redirect alone is not proof of settlement.
- An UNKNOWN outcome must be resolved through inquiry/reconciliation before retrying or routing to another provider.
- Order remains responsible for its own state transition after receiving the durable payment outcome.

## ADR-019 — Payment deadline is globally configured at platform level

**Status:** ACCEPTED

**Decision**  
The payment timeout is configurable centrally at platform level. It is not independently overridden by Organization or Branch in V1.

**Consequences**

- Resolve the global timeout when creating the payment and persist the resulting expiry/deadline snapshot.
- The exact duration/default value and the effect of a later configuration change on already-created payments remain OPEN.
- The deadline governs Payment initiation and gateway-attempt eligibility; its exact expiry behavior must follow the approved Payment lifecycle.

## ADR-020 — Automatic routing considers priority and gateway health; support both fallback paths

**Status:** ACCEPTED

**Decision**  
Automatic gateway routing considers both configured priority and provider/account health. When a selected gateway is definitively unavailable or the attempt definitively fails without settlement, the system may automatically fall back to another eligible gateway. The customer may also be offered the option to reselect an eligible gateway.

**Consequences**

- Health and priority must both influence routing; do not implement priority-only routing as the final behavior.
- Exact health signals, evaluation window, thresholds, priority/health ordering, and tie-breaking remain OPEN and must be documented before implementation.
- Automatic fallback or customer reselection is prohibited while the previous gateway outcome is `UNKNOWN`; inquiry/reconciliation must resolve it first.
- A definitive failure must establish that no charge/settlement occurred before another gateway is attempted.
- Each retry remains a distinct PaymentAttempt pinned to exactly one Organization-owned Merchant Account/provider.

## ADR-021 — Gateway fees are borne by the customer

**Status:** ACCEPTED — CALCULATION DETAILS OPEN

**Decision**  
Gateway/payment processing fees are passed on to the customer rather than absorbed by the Organization.

**Consequences**

- The customer must see the fee and final payable amount before authorizing payment.
- The fee must be represented transparently in the trusted payable/quote contract; Payment must not silently mutate an Order amount.
- The fee formula, applicable base (for example, gateway remainder versus another approved basis), provider-specific fee variability, and legal/provider-contract permissibility remain OPEN.
- Do not charge a fee that is prohibited by applicable law, provider contract, or the selected provider's documented rules. This does not change the selected business preference; it is a production validation requirement.



## ADR-025 — Branch rejection after successful payment creates a refund request

**Status:** ACCEPTED

**Decision**  
When the Branch rejects an Order that has already been fully paid, the system automatically creates a Refund request associated with that Order/Payment. The request is not executed automatically: it remains pending until an authorized Organization manager approves it under ADR-015.

**Consequences**

- The Order rejection event/command must be consumed idempotently by the Payment integration.
- Duplicate rejection events must not create duplicate Refund requests.
- No money movement occurs before Organization-manager approval.
- Payment and Order remain separate bounded contexts; Order communicates the rejection through the approved integration contract/event.



## ADR-027 — Keep Payment as one unified Bounded Context

**Status:** ACCEPTED

**Decision**  
Payment remains one unified Bounded Context in V1. Internally, organize its code into cohesive modules such as Payment, Gateway, Routing, Refund, and Reconciliation. These modules are not separate Bounded Contexts or independently deployed services.

**Consequences**

- Keep one Payment context boundary, module ownership, and integration surface.
- Do not introduce cross-context contracts between these internal Payment modules unless a clear technical need arises.

# Open decisions requiring product/provider input

| ID      | Question                                                                                          | Why it matters                                                                                   | Blocks                         |
| ------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------ |
| OPEN-01 | Which gateway provider is first for production?                                                   | Determines the real adapter, callback, verify, inquiry, refund and sandbox behavior.            | First real adapter              |
| OPEN-02 | Does the Organization's central merchant account contractually cover each Branch using it?       | Routing inheritance is not proof of acquiring authorization for every Branch.                  | Account eligibility             |
| OPEN-03 | What exact denomination/conversion does the first provider require? (**Order/Pricing integer Toman confirmed** via `OrderCurrency.TOMAN` / `PricingCurrency.TOMAN`.) | Prevents amount/unit mismatch between Payment and provider. | Provider adapter |
| OPEN-05 | What exact Order state is payable and what Order transition follows full settlement? | Payment must not assume or own Order lifecycle behavior. | Order integration |
| OPEN-06 | What is the global payment timeout value, and do later config changes affect existing payments?    | Determines expiry and reservation lifecycle.                                                     | Expiration/reconciliation       |
| OPEN-08 | Does customer choice expose every eligible gateway or only a configured subset?                   | Determines the customer gateway-list contract.                                                   | Gateway list query              |
| OPEN-09 | What are the health signals/thresholds and how do they combine with priority/tie-breaking?        | Needed for deterministic, explainable automatic routing.                                         | Routing policy                  |
| OPEN-10 | How will environment-variable references be provisioned/rotated for each merchant account in production? | The accepted secret source must work operationally for multiple Organizations/providers.       | Production credentials          |
| OPEN-11 | Which callback/webhook security mechanism does the first provider use?                            | Signature and replay validation are provider-specific.                                           | Production callback             |
| OPEN-12 | What exact fee formula/base is used, and is passing the fee permitted by law/provider contract?   | Customer-visible total and quote integrity depend on it.                                         | Fee calculation/production     |
| OPEN-14 | What refund reasons, evidence and approval workflow are required beyond Organization-manager approval? | Defines operational review without changing the accepted approval requirement.                 | Refund presentation/application |
| OPEN-15 | Which partial-refund capabilities does the selected provider support?                             | A selected full/partial refund feature must be capability-checked per provider.                 | Provider refund adapter         |
| OPEN-16 | What exact refund amount should be requested when a Branch rejects an already-paid Order (full vs. partial)? | Branch-rejection refund automation creates one `REQUESTED` Refund; provisional default is full remaining refundable amount pending manager approval and product ratification. | Branch-rejection refund policy |

> Note on numbering gaps: ADR-017, ADR-022–ADR-024, ADR-026 and OPEN-04, OPEN-07, OPEN-13 were retired when Wallet, Funding, and mixed-tender processing were removed from V1 scope (`0.4-online-only`). Historical numbering is preserved intentionally.

## Change log

- `0.1-draft`: Initial Multi-Gateway planning decisions.
- `0.2-decisions` (2026-12-30): Ratified multi-gateway support, Organization-central Merchant Accounts with Branch routing inherit/override, Toman, global platform timeout, priority + health routing with automatic fallback and customer reselection, customer-borne gateway fees, Organization-manager refund approval, full/partial refunds, and environment-variable secret resolution. Cash/pay-on-delivery and other non-online payment methods are excluded from V1.
- `0.4-online-only` (2026-12-30): Removed mixed-tender processing from V1. The full payable amount is collected through one online gateway per attempt; multi-provider routing, verification, reconciliation, refund approval, and Branch-rejection refund-request decisions remain.
- `0.5-remediation` (2026-12-30): Standardized one Payment obligation per Order (`payments_order_key` + `Payment.reopenForNewAttempt`), multi-attempt initiation idempotency (`payment_initiation_idempotency` + `PaymentAttempt.initiationId` + V2/V1 fingerprint matching), explicit `OrderCancellationCategory` separation (`BRANCH_REJECTED | CUSTOMER_REQUESTED | OPERATIONAL_FAILURE | SYSTEM_EXPIRED`) + late-settlement refund policy (`CancelledOrderRefundPolicy`), canonical global lock DAG (`orders -> payments -> payment_initiation_idempotency -> payment_attempts -> refunds -> outbox/history`), two-bucket refund capacity isolation (`EXCESS_SETTLED` + `EXCESS_PAYMENT` refunds + `RefundCapacityPolicy`), durable `payment_settlement_recoveries` + `PaymentCallbackInboxStatus` atomic processing, `MerchantAccount.hasTransactions` credential lock, and Prisma 7 PG raw SQL `P2010`/`TransactionWriteConflict` retry safety — while keeping `OPEN-05`, `OPEN-06`, `OPEN-12`, and `OPEN-16` explicitly open.
