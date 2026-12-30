# Payment Bounded Context — Master Architecture & Implementation Specification

**Project:** Tarkhineh  
**Context:** `src/contexts/payment`  
**Document type:** Pre-implementation specification for an AI coding agent  
**Status:** Proposed architecture baseline; provider-specific decisions remain open  
**Version:** 0.1-draft

---

## 0. Instructions to the implementation agent

This document is the target specification for implementing the Payment Bounded Context. It is not evidence that any feature already exists.

Before changing code, the agent MUST:

1. Inspect the repository's actual module patterns, `package.json` scripts, Prisma schema layout, migration conventions, shared ports, error conventions, CQRS registration, logging, clock, transaction and outbox facilities.
2. Inspect the current `Order`, `Pricing`, `OrganizationManagement`, `AccessControl`, and `IdentityAccess` contracts and implementations. Do not infer their exact APIs from this document.
3. Compare the current repository with this specification and record discrepancies before implementing.
4. Preserve existing conventions where they are sound: TypeScript, NestJS, CQRS, DDD boundaries, ports/adapters, Prisma persistence mappers, `.js` import suffixes, and the project's established Unit of Work pattern.
5. Keep the Domain layer free of NestJS, Prisma, HTTP, provider SDK, and infrastructure imports.
6. Do not invent provider API fields, verification rules, callback signatures, refund semantics, fee behavior, or currency conversion. Those MUST come from the selected provider's current official documentation and sandbox behavior.
7. Do not store or log merchant secrets, card data, CVV/CVC, PIN, authorization headers, or unsanitized provider payloads.
8. Do not claim that production payment processing is ready until a real merchant account is approved, credentials are configured securely, and provider verification has been tested.
9. Treat every item marked **OPEN** as a decision that must be resolved before implementing the affected behavior. Do not silently choose a business rule.
10. Implement in the phases in `IMPLEMENTATION-STATUS.md`; keep that checklist current and report test evidence for completed items.

Use the RFC terms **MUST**, **MUST NOT**, **SHOULD**, and **MAY** normatively.

## 1. Context purpose

The Payment Bounded Context owns the lifecycle of money collection and refunds for Tarkhineh orders. It provides a provider-independent application model over multiple payment gateway providers and multiple merchant accounts.

The design MUST support:

- More than one gateway provider at the same time.
- Multiple merchant accounts for the same provider.
- Merchant accounts owned at Organization or Branch level.
- Branch payment configuration that either inherits the Organization configuration or overrides it.
- Customer-selected gateway routing.
- System-selected automatic gateway routing.
- Payment attempts, server-side verification, inquiry/reconciliation, and refunds.
- Idempotent handling of duplicate client requests, callbacks, webhooks, and provider responses.
- Clear separation between Payment status and Order status.

The selected provider for the first production adapter has not yet been decided. The first implementation phase SHOULD use a fake/sandbox gateway adapter so that the domain and application workflows can be tested without production credentials.

## 2. Accepted product decisions

The following decisions were explicitly selected for Tarkhineh:

1. **Multi-gateway:** the system must support different payment providers, not a single hard-coded provider.
2. **Dual selection mode:** both customer selection and automatic system selection must be supported.
3. **Organization and Branch configuration:** payment configuration must be possible at both levels.
4. **Branch inheritance:** a branch must be able to inherit the organization's effective gateway configuration or use a branch-specific override.

The following are architectural guardrails proposed by this specification. They SHOULD be accepted unless repository or provider constraints require a documented change:

- Domain monetary values are represented as integer Toman amounts in V1.
- Payment amount comes from a trusted server-side Order/Price Quote contract, never from a client-supplied amount.
- A browser redirect/callback is not by itself proof of payment; the backend must verify or inquire with the provider.
- External network calls MUST NOT be made while holding a database transaction open.
- Unknown provider outcomes MUST be reconciled before retrying through another gateway.
- Each gateway attempt is pinned to the merchant account and provider chosen when the attempt was created.
- All externally visible state transitions and callback processing must be idempotent.

## 3. Bounded Context boundaries

### 3.1 Payment owns

- Payment records and payment lifecycle.
- Payment attempts and provider transaction references.
- Merchant account metadata and its ownership/scope.
- Effective payment routing configuration at Organization and Branch level.
- Gateway selection and routing decisions.
- Provider-neutral gateway contracts and normalized gateway outcomes.
- Refund records and refund lifecycle.
- Payment audit history, outbox events, and reconciliation state owned by this context.

### 3.2 Payment does not own

- Order creation, order status transitions, order cancellation policy, or order acceptance. These belong to `Order`.
- Price calculation, tax, discount allocation, or the authoritative Price Quote. These belong to `Pricing`.
- Organization and Branch lifecycle/profile data. These belong to `OrganizationManagement`.
- User identity or authentication. These belong to `IdentityAccess`.
- RBAC policy storage/evaluation. These belong to `AccessControl`.
- Cardholder data or the bank's internal payment processing.

Payment MUST NOT update tables owned by another Bounded Context directly. Cross-context communication must use application contracts, integration events, or adapters consistent with repository conventions.

## 4. Context topology and dependencies

Target logical flow:

```text
Client
  |
  v
Payment HTTP API
  |
  v
Payment Application (commands / queries)
  |                         \
  v                          v
Order payment read port   Payment Routing Service
  |                          |
  v                          v
Order-owned contract      Merchant Account + Routing Policy
                             |
                             v
                      Gateway Registry
                             |
                 +-----------+-----------+
                 |           |           |
                 v           v           v
              Adapter A   Adapter B   Adapter C
                 |           |           |
                 +-----------+-----------+
                             |
                             v
                       External Provider
```

Integration back from Payment to Order SHOULD use a durable integration event/outbox and an idempotent Order-side consumer, unless an existing repository-standard integration mechanism is materially better. Payment MUST NOT mutate Order persistence directly.

Payment may consume read-only Organization/Branch data through a port/adapter. It must not own or duplicate the Organization/Branch aggregate.

The desired dependency rule is:

- `payment/domain` depends only on the language/runtime and shared domain primitives that are already approved for cross-context use.
- `payment/application` depends on Payment domain and Payment-owned ports/contracts.
- `payment/infrastructure` implements ports and integrates with Prisma, providers, Order and other contexts.
- `payment/presentation` maps HTTP requests/responses to application commands/queries.

No provider SDK or Prisma type may leak into Domain or public application contracts.

## 5. Ubiquitous language

| Term                | Definition                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Gateway Provider    | The external payment service provider (PSP/payment facilitator) with its own API protocol.                       |
| Merchant Account    | A business acceptance account/credential set registered with one provider, owned by an Organization or a Branch. |
| Payment             | The Payment-context record representing an attempt to settle an Order's payable obligation.                      |
| Payment Attempt     | One specific attempt to initiate and complete a payment through one Merchant Account/provider.                   |
| Gateway Transaction | The provider-side transaction identified by provider references.                                                 |
| Routing Policy      | Rules describing which Merchant Accounts are eligible and how one is selected.                                   |
| Customer Choice     | The customer selects one of the eligible, safe-to-display gateway options.                                       |
| Automatic Routing   | The server selects an eligible Merchant Account using configured routing rules.                                  |
| Refund              | A request to return some or all of a successfully captured payment.                                              |
| Inquiry             | A provider-side status lookup used to resolve an unknown or delayed outcome.                                     |
| Reconciliation      | A controlled process that compares local payment state with provider-side authoritative state.                   |

A Gateway Provider is not a Merchant Account. One provider MAY have many merchant accounts, with different owners, credentials, environments, and capabilities.

## 6. Domain model and aggregate boundaries

The following is the target conceptual model. Exact class names and persistence shape may be adjusted to existing repository conventions without changing invariants.

### 6.1 Payment aggregate root

Suggested fields:

```ts
interface PaymentFields {
  id: string;
  organizationId: string;
  branchId: string;
  orderId: string;
  priceQuoteId: string;
  amountInToman: number;
  currency: 'TOMAN';
  status: PaymentStatus;
  idempotencyKey: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date | null;
  succeededAt: Date | null;
}
```

The implementation may use Value Objects instead of primitive values. This interface is illustrative, not a required DTO.

Payment invariants:

- Payment MUST reference exactly one Order and the authoritative quote/version used to determine its amount.
- Organization, Branch, Order, and Quote identities MUST be consistent according to trusted Order data.
- Amount MUST be positive, safe, and in the supported V1 currency/unit.
- Amount MUST NOT be accepted as authoritative from an untrusted HTTP body.
- A Payment MUST NOT have more than one successful capture/settlement for the same payment obligation.
- A successful payment MUST NOT transition back to pending or failed.
- A payment with an unresolved attempt outcome MUST NOT be treated as failed or automatically rerouted.
- Payment status and Order status are independent state machines.
- Version/concurrency protection MUST prevent conflicting terminal transitions.

**V1 scope proposal:** one full-payment obligation per Order, with retries represented as PaymentAttempts. Split tender and multiple partial customer payments are out of V1 unless the existing Order model requires them. This is an OPEN business decision to confirm before schema finalization.

### 6.2 PaymentAttempt entity

A PaymentAttempt represents one attempt through exactly one Merchant Account and provider.

Suggested fields:

```ts
interface PaymentAttemptFields {
  id: string;
  paymentId: string;
  merchantAccountId: string;
  provider: GatewayProvider;
  attemptNumber: number;
  status: PaymentAttemptStatus;
  amountInToman: number;
  providerTransactionId: string | null;
  providerReference: string | null;
  redirectUrl: string | null;
  initiatedAt: Date | null;
  completedAt: Date | null;
  failureCode: string | null;
  failureMessage: string | null; // sanitized, non-sensitive
  version: number;
  createdAt: Date;
  updatedAt: Date;
}
```

Attempt invariants:

- Provider and Merchant Account are pinned at attempt creation and cannot be silently changed afterward.
- Amount/currency are copied from the parent Payment and cannot be changed by provider callback input.
- Provider transaction identifiers MUST be unique within the correct provider/account namespace when present.
- Duplicate callbacks or verification responses MUST be idempotent.
- An `UNKNOWN` attempt outcome requires inquiry/reconciliation; it is not equivalent to failure.
- A new attempt MUST NOT be created while a previous attempt is `UNKNOWN` unless provider inquiry or an approved risk policy establishes that no charge occurred.
- Provider raw responses MUST be sanitized before persistence or logging.

### 6.3 MerchantAccount aggregate root

Suggested fields:

```ts
interface MerchantAccountFields {
  id: string;
  organizationId: string;
  ownerType: 'ORGANIZATION' | 'BRANCH';
  ownerBranchId: string | null;
  provider: GatewayProvider;
  displayName: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  credentialSecretRef: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  version: number;
  createdAt: Date;
  updatedAt: Date;
}
```

MerchantAccount invariants:

- `ownerType = ORGANIZATION` requires `ownerBranchId = null`.
- `ownerType = BRANCH` requires a non-null branch belonging to `organizationId`.
- A branch-owned Merchant Account is usable only for that exact branch.
- An Organization-owned Merchant Account is potentially usable by its Organization branches only where the provider agreement and organization policy permit it.
- Credentials are referenced through a secret manager abstraction. Plaintext secrets MUST NOT be returned by queries, written to ordinary logs, or stored in application source/config files.
- A Merchant Account must be active and in the correct environment before it can be routed.
- Provider capabilities must be checked before offering operations such as partial refund or inquiry.

The database may store provider-specific non-secret metadata required for operation, but it must not store card PAN, CVV/CVC, PIN, or other prohibited cardholder authentication data.

### 6.4 PaymentRoutingPolicy aggregate root

The policy defines effective gateway selection for an Organization or Branch.

Conceptual fields:

```ts
interface PaymentRoutingPolicyFields {
  id: string;
  organizationId: string;
  ownerType: 'ORGANIZATION' | 'BRANCH';
  ownerBranchId: string | null;
  branchConfigurationMode?: 'INHERIT' | 'OVERRIDE';
  selectionMode: 'CUSTOMER_CHOICE' | 'AUTOMATIC' | 'BOTH';
  routingStrategy: 'PRIORITY';
  entries: readonly PaymentRoutingEntry[];
  version: number;
}

interface PaymentRoutingEntry {
  merchantAccountId: string;
  priority: number;
  customerSelectable: boolean;
  automaticEligible: boolean;
  enabled: boolean;
}
```

Rules:

- Organization owns the default payment routing policy.
- Branch policy is either `INHERIT` or `OVERRIDE`.
- Under `INHERIT`, the branch resolves the Organization's active entries and applicable accounts, filtered for branch/provider eligibility.
- Under `OVERRIDE`, the Branch's explicit entries replace the inherited entries. Do not silently merge the two lists.
- A branch override must not make an Organization-owned account usable if the provider agreement or account policy excludes that branch.
- If an override has no eligible accounts, payment initiation must fail with a domain/application error; it must not silently fall back to Organization entries.
- Selection mode controls which selection paths are allowed. `BOTH` allows a customer-choice request and a server-selected automatic request; it does not mean one attempt can use two gateways.
- Priority ordering must be deterministic. Proposed convention: lower numeric value wins (priority 1 before priority 2). Confirm this before implementation.
- Routing entries may refer only to Merchant Accounts owned by the same Organization and valid for the effective scope.

### 6.5 Refund aggregate root

Suggested fields:

```ts
interface RefundFields {
  id: string;
  organizationId: string;
  paymentId: string;
  paymentAttemptId: string;
  merchantAccountId: string;
  amountInToman: number;
  status: RefundStatus;
  idempotencyKey: string;
  providerRefundId: string | null;
  reason: string | null;
  version: number;
  requestedAt: Date;
  completedAt: Date | null;
}
```

Refund invariants:

- Refund amount must be positive.
- Refunds may reference only a successful/captured payment attempt, subject to provider semantics.
- Sum of successful refunds MUST NOT exceed the captured amount.
- Pending/unknown refunds should reserve refundable capacity until reconciled so concurrent requests cannot over-refund.
- Partial refund is allowed only if the provider adapter/account capability supports it.
- Refund operations are idempotent.
- Provider-specific refund references are unique in the appropriate namespace.

### 6.6 What is not a Domain entity

- Gateway adapters are Infrastructure implementations, not entities.
- Gateway Registry is an Application/Infrastructure abstraction, not a persisted business aggregate.
- Raw callback DTOs are Presentation/Infrastructure data, not Domain entities.
- Provider secrets are handled through a secret resolver; they are not Value Objects or plain Domain fields.

## 7. Status models and state transitions

The exact final enum names must be aligned with established repository conventions. The following are recommended V1 states.

### 7.1 PaymentStatus

- `PENDING`: payment obligation exists and may be attempted/retried.
- `PROCESSING`: at least one attempt is in progress or awaiting provider resolution.
- `SUCCEEDED`: a provider-confirmed payment was captured/settled.
- `FAILED`: payment is terminally failed and no retry is allowed under policy.
- `CANCELLED`: payment was explicitly cancelled before successful settlement.
- `EXPIRED`: payment window ended without successful settlement.
- `PARTIALLY_REFUNDED`: a successful partial refund exists.
- `REFUNDED`: the full captured amount has been successfully refunded.
- `REQUIRES_RECONCILIATION`: provider outcome cannot safely be determined automatically.

The implementation must define whether `PROCESSING` and `REQUIRES_RECONCILIATION` are persisted states or derived operational states. Do not mix a provider timeout with a confirmed failure.

### 7.2 PaymentAttemptStatus

Recommended states:

- `CREATED`
- `INITIATION_PENDING`
- `AWAITING_CUSTOMER`
- `VERIFY_PENDING`
- `SUCCEEDED`
- `FAILED`
- `CANCELLED`
- `EXPIRED`
- `UNKNOWN`

`UNKNOWN` is an important safety state. It means the system does not yet know whether the provider accepted/charged the transaction.

### 7.3 RefundStatus

Recommended states:

- `REQUESTED`
- `PROCESSING`
- `SUCCEEDED`
- `FAILED`
- `UNKNOWN`
- `CANCELLED` (only where cancellation is supported and meaningful)

### 7.4 State transition rules

- State changes MUST occur through explicit Domain methods/policies.
- Terminal success states MUST be immutable except for a separate refund lifecycle; a refund must not rewrite the historical PaymentAttempt into failed.
- A duplicate success callback for an already successful attempt must return the already-established outcome without duplicating events or counters.
- A contradictory callback after provider-confirmed success must trigger inquiry/reconciliation, not overwrite success.
- A timeout after sending an initiation/verify request must result in an unknown/pending outcome, not automatic failure.
- Order status transitions are not performed directly by Payment entities.

## 8. Money, currency, and provider unit conversion

- V1 domain money uses integer Toman unless the repository's existing Money abstraction dictates a compatible alternative.
- Floating point arithmetic MUST NOT be used for amounts.
- Every amount must carry an explicit currency/unit contract.
- Provider-specific conversions (for example, if a provider API expects a different denomination) belong in that provider's adapter and must be covered by tests.
- Conversion must be explicit, reversible where appropriate, overflow-safe, and based on current official provider documentation.
- Never assume all providers use the same unit or rounding convention.
- Amount sent to provider, amount verified from provider, and local Payment amount must be compared under the provider's documented unit semantics.

**OPEN:** Confirm whether V1 supports only Toman and one full payment per Order. The current Tarkhineh domain already uses Toman in Promotion/Pricing, but Payment must confirm the Order quote contract's exact currency semantics.

## 9. Routing and effective configuration resolution

### 9.1 Resolve scope

For a payment request:

1. Load trusted Order payment information using a Payment-owned read port implemented against an Order-owned contract.
2. Obtain `organizationId`, `branchId`, `orderId`, quote identity, payable amount, currency, payment eligibility, and any expiry/version needed.
3. Resolve the Branch routing mode.
4. If mode is `INHERIT`, load the Organization policy and resolve only accounts permitted for this Branch.
5. If mode is `OVERRIDE`, use the Branch's configured entries only.
6. Filter out inactive accounts, unsupported environment, unsupported payment operation/currency, and accounts not valid for the Organization/Branch.
7. Return a safe list of customer-selectable options or select one automatically.

### 9.2 Customer choice

- Expose opaque gateway option IDs and safe display information only.
- Never expose Merchant Account credentials, secret references, internal provider tokens, or sensitive configuration.
- A client-supplied option ID must be revalidated server-side against the current effective policy and Order scope.
- The server must not trust a client-supplied provider name or account ID without resolving it against allowed options.

### 9.3 Automatic routing

- V1 uses deterministic `PRIORITY` routing unless another strategy is approved.
- Selection must be deterministic for a given policy and candidate set.
- A candidate must be eligible and active before selection.
- Fallback to another provider is allowed only after the previous attempt is known not to have charged/settled. An unresolved `UNKNOWN` attempt blocks blind failover.
- Do not route based solely on client-supplied information.

### 9.4 Routing policy changes

- Changes to routing configuration apply to new attempts.
- Existing PaymentAttempts remain pinned to the original Merchant Account/provider.
- Deactivating an account must not erase transaction history or prevent verification/inquiry/refund of existing attempts where provider access remains necessary.

## 10. Gateway abstraction

### 10.1 Provider-neutral port

The Application layer should define a provider-neutral contract. Exact types must be refined during implementation, but it should cover at least:

```ts
export interface PaymentGatewayPort {
  initiatePayment(
    input: InitiateGatewayPaymentInput,
  ): Promise<GatewayInitiationResult>;
  verifyPayment(
    input: VerifyGatewayPaymentInput,
  ): Promise<GatewayVerificationResult>;
  inquirePayment(
    input: InquireGatewayPaymentInput,
  ): Promise<GatewayInquiryResult>;
  refundPayment(input: RefundGatewayPaymentInput): Promise<GatewayRefundResult>;
}
```

Callback parsing/signature verification and webhook support may be separate capabilities/interfaces if providers differ materially.

### 10.2 Normalized results

Provider responses must be mapped to normalized outcomes such as `SUCCEEDED`, `FAILED`, `PENDING`, or `UNKNOWN`, including:

- provider transaction/reference identifiers;
- verified amount and denomination;
- provider status/code for diagnostics (sanitized);
- verification timestamp;
- a clear indication whether a failure is definitive or unresolved.

The adapter must not return an unverified browser callback as a successful verification result.

### 10.3 Gateway Registry

The Registry resolves an adapter by a typed provider identifier. It must fail explicitly if no adapter is registered. It must not silently select a default gateway.

### 10.4 Provider capabilities

Providers differ. Model capabilities explicitly, at least where relevant:

- payment initiation;
- server-side verification;
- inquiry/status lookup;
- full refund;
- partial refund;
- webhook support;
- sandbox support;
- supported currencies/amount denomination;
- whether callback signature validation is provided.

The Application layer must check capabilities before advertising/attempting a feature. Do not pretend every provider supports every operation.

## 11. Application use cases

Suggested commands:

- `CreatePayment` / `InitiatePayment`
- `ProcessPaymentCallback`
- `VerifyPayment`
- `ProcessPaymentWebhook`
- `RequestRefund`
- `ReconcilePayment`
- `ConfigureMerchantAccount`
- `UpdateMerchantAccount`
- `DeactivateMerchantAccount`
- `ConfigureOrganizationPaymentRouting`
- `ConfigureBranchPaymentRouting`

Suggested queries:

- `GetPaymentById`
- `GetPaymentByOrder`
- `GetAvailablePaymentGateways`
- `ListMerchantAccounts`
- `GetEffectivePaymentRoutingConfiguration`
- `GetRefundById`
- `ListPaymentAttempts`

The agent must inspect current controllers and naming patterns before fixing exact endpoint names. Route proposals are not immutable contracts.

### 11.1 Initiate payment workflow

1. Authenticate/authorize caller according to Order/customer rules.
2. Resolve idempotency key and request fingerprint.
3. Load trusted Order payment snapshot from Order contract.
4. Confirm Order is in a payable state and has a valid immutable Price Quote.
5. Obtain amount/currency from trusted server-side data; ignore/reject client amount fields.
6. Resolve effective Organization/Branch routing policy.
7. Validate customer-selected option or perform automatic routing.
8. In a short local Unit of Work, create/reuse the Payment and create a PaymentAttempt in `INITIATION_PENDING`; persist idempotency mapping.
9. Commit the local transaction.
10. Call the selected provider adapter outside the DB transaction.
11. Persist normalized initiation outcome in a new short transaction. On an ambiguous timeout, mark attempt `UNKNOWN` or equivalent and schedule inquiry/reconciliation.
12. Return a safe redirect/action response to the client.

Do not keep a DB transaction open across provider HTTP calls.

### 11.2 Callback and verification workflow

1. Receive provider callback at a public, provider-specific or safely resolvable endpoint.
2. Treat it as an untrusted notification that verification is required; do not trust browser query parameters as proof.
3. Resolve the attempt using a server-generated opaque reference or provider references, with strict account/provider scoping.
4. Verify callback signature/token when the provider supports it.
5. Call provider server-to-server verification/inquiry as documented.
6. Validate provider transaction identity, amount, currency/unit, merchant account, and expected attempt/payment state.
7. In a local transaction, lock/update attempt and payment idempotently, persist sanitized provider references, and write integration/outbox event(s).
8. Return a safe customer response. Never disclose secrets or provider raw payloads.

### 11.3 Refund workflow

1. Authorize refund request.
2. Load successful payment and relevant successful attempt.
3. Check provider capability and remaining refundable amount.
4. Enforce idempotency and reserve refund capacity transactionally.
5. Call provider outside the DB transaction.
6. Persist success/failure/unknown outcome.
7. Reconcile unknown refund outcomes before allowing additional refunds beyond safely available capacity.
8. Publish an integration event after durable state change.

## 12. Order and Pricing integration

### 12.1 Trusted amount source

Payment must use a trusted server-side Order payment contract. It must not accept an amount as authoritative from the client.

The contract should provide the minimum required information, subject to actual Order implementation:

```ts
interface OrderPaymentSnapshot {
  orderId: string;
  organizationId: string;
  branchId: string;
  priceQuoteId: string;
  payableAmountInToman: number;
  currency: 'TOMAN';
  paymentEligible: boolean;
  paymentDeadline: Date | null;
  orderVersion: number;
}
```

This is a conceptual contract. The agent must adapt it to the real Order/Price Quote model and avoid duplicating financial calculation logic.

### 12.2 Payment success and Order

- Payment records verified payment outcome.
- Payment publishes a durable integration event such as `PaymentSucceeded`.
- Order consumes the event idempotently and applies its own state transition/policy.
- Payment MUST NOT directly set Order status to `CONFIRMED`, `ACCEPTED`, or any other Order-owned state.
- A successful payment does not automatically imply the branch has accepted or begun preparing the order.
- Exact Order transition after payment success is **OPEN** and must be aligned with existing Order lifecycle.

### 12.3 Payment failure/cancellation/expiry

Payment publishes the appropriate durable event where Order needs to react. Order owns whether and how its state changes. Payment must not unilaterally cancel an Order.

### 12.4 Quote immutability

Payment must be tied to the exact Price Quote/order amount it was created for. If an Order is repriced or its payable amount changes, do not silently mutate an existing Payment or Attempt. Define an explicit cancellation/expiry/new-payment flow with Order.

## 13. Persistence, transaction and concurrency requirements

The final Prisma schema must follow the repository's schema-file and migration conventions. Do not create migrations before reviewing existing conventions.

Suggested logical tables:

- `Payment`
- `PaymentAttempt`
- `MerchantAccount`
- `PaymentRoutingPolicy`
- `PaymentRoutingEntry` (or an equivalent normalized relation)
- `Refund`
- provider callback/webhook inbox records if required for deduplication
- Payment outbox records if the repository does not already provide a shared outbox

Required database protections:

- unique idempotency key in the correct tenant/operation scope;
- unique provider transaction reference in a provider + Merchant Account namespace where provider semantics allow;
- foreign key from `PaymentAttempt` to `Payment` and `MerchantAccount` within Payment context;
- foreign key from `Refund` to Payment/Attempt within Payment context;
- indexes for organization, branch, order, status, created time, provider references, and reconciliation due time;
- version column/conditional update for concurrent state changes;
- uniqueness or locking preventing more than one successful settlement for a payment obligation;
- uniqueness/deduplication for provider callback/webhook event IDs where available.

Avoid cross-Bounded-Context foreign keys to tables owned by Order/Organization unless current repository conventions explicitly require them. Validate cross-context references through contracts.

### Transaction boundaries

Use Unit of Work for related local writes, such as:

- create/reuse Payment + create PaymentAttempt + idempotency record;
- update Payment/Attempt + create outbox event;
- reserve refund capacity + create Refund;
- finalize verification + update Payment/Attempt + create outbox event.

Never wrap external provider HTTP calls in the same database transaction. The workflow must tolerate process termination between local commit and external request/result persistence.

### Concurrency

- Use optimistic version checks and/or row locks according to repository patterns.
- Lock ordering must be consistent to reduce deadlocks.
- A duplicated event/request must not duplicate settlement, refund, or outbox effects.
- Unknown payment/refund states must conservatively reserve relevant capacity until reconciliation.

## 14. Idempotency and duplicate handling

Idempotency is mandatory for:

- creating/initiating a Payment;
- processing callbacks and webhooks;
- verifying a provider transaction;
- creating a Refund;
- consuming Payment integration events in Order.

For client commands:

- require or generate a stable idempotency key according to API policy;
- persist request fingerprint and result/reference;
- same key + same logical payload returns the original result;
- same key + different payload returns an idempotency conflict;
- scope keys by organization and operation, not globally without tenant context.

For provider notifications:

- deduplicate using provider event ID where available;
- otherwise use a deterministic composite key of provider/account/transaction/event type and validated payload identity;
- never rely only on a browser redirect occurring once.

## 15. Outbox, events and integration

Use the existing repository-standard Outbox if one exists. Otherwise propose a Payment-owned transactional outbox.

Suggested integration events:

- `PaymentInitiated`
- `PaymentSucceeded`
- `PaymentFailed`
- `PaymentExpired`
- `PaymentCancelled`
- `RefundSucceeded`
- `RefundFailed`

Events must contain stable identifiers, organization/branch/order/payment IDs, amount/currency where needed, event ID, schema version, and occurred time. Do not include secrets, PAN/CVV, raw callback payloads, or unnecessary PII.

Event consumers must be idempotent. Delivery is expected to be at-least-once; do not assume exactly-once delivery.

## 16. Security and privacy

- All customer and administrative endpoints must use the appropriate existing authentication and authorization patterns.
- Merchant-account management must enforce Organization/Branch ownership and granular permissions.
- Branch administrators must not configure or use another Branch's Merchant Account unless an explicit Organization-level permission/policy grants it.
- Credentials must be fetched through a `PaymentSecretResolverPort` backed by a secure secret store/environment adapter. Do not return credentials from read APIs.
- Callback endpoints may be unauthenticated at the application-user level but must use provider-specific signature/token checks or server-side verification as required by provider docs.
- Validate amount, currency/unit, merchant account, provider transaction reference, attempt state, and tenant/scope on every verification.
- Apply request size limits, rate limits, replay protection, and safe error responses to public callback endpoints.
- Use HTTPS in production.
- Redact secrets, auth headers, sensitive query parameters, and raw payment payloads from logs/traces.
- Do not store card PAN, CVV/CVC, PIN, or payment credentials belonging to the cardholder. Use hosted redirect/hosted payment page or provider-approved tokenization so Tarkhineh does not handle card authentication data.

## 17. HTTP/API surface (proposed, subject to current conventions)

Potential customer/order flows:

- `GET .../orders/:orderId/payment-gateways` — list safe eligible options.
- `POST .../orders/:orderId/payments` — create/reuse a Payment and initiate an attempt; accept selection option ID or automatic mode, not amount.
- `GET .../payments/:paymentId` — retrieve safe Payment state.
- provider callback/webhook endpoint(s) — process provider notifications.

Potential administrative flows:

- create/update/deactivate Organization or Branch Merchant Accounts;
- configure Organization routing policy;
- configure Branch routing as `INHERIT` or `OVERRIDE`;
- list Payment, Attempts, and Refunds under authorized scope;
- request full/partial Refund where supported.

These route names are proposals only. The agent must inspect project route conventions, authorization decorators, DTO validation, pagination, and response/problem-details standards before implementing.

## 18. Observability and operations

Record structured, correlated logs with:

- paymentId, attemptId, orderId, organizationId, branchId;
- provider and merchantAccountId (never credentials);
- idempotency outcome;
- normalized provider outcome/code;
- callback/verification correlation IDs;
- refundId and reconciliation state.

Add metrics/alerts for:

- initiation success/failure/unknown rate per provider;
- verification success/failure/unknown rate;
- callback latency and duplicate volume;
- unresolved UNKNOWN attempts and refunds;
- reconciliation backlog/age;
- refund failures;
- provider latency and availability.

A reconciliation job must be bounded, retry-safe, observable, and rate-limited to provider constraints.

## 19. Testing strategy and acceptance criteria

### Domain unit tests

- valid/invalid amount and currency;
- all Payment/Attempt/Refund state transitions;
- no double success;
- unknown outcome cannot be treated as definitive failure;
- branch ownership invariants for MerchantAccount;
- INHERIT/OVERRIDE resolution rules;
- deterministic priority selection;
- no over-refund, including concurrent/pending refund capacity;
- immutable provider/account pinning on attempts.

### Application tests

- amount is loaded from trusted Order contract and client amount is ignored/rejected;
- customer-selected option is revalidated;
- automatic routing chooses a deterministic eligible account;
- inactive/wrong-scope account is rejected;
- duplicate idempotency request returns original result;
- same idempotency key with different payload conflicts;
- provider call occurs outside database transaction;
- timeout results in UNKNOWN and does not trigger blind failover;
- callback invokes verification/inquiry and cannot directly mark success;
- duplicate callback/webhook emits no duplicate settlement event;
- Payment success publishes durable event; Order consumer behavior is tested separately;
- unsupported refund capability is rejected.

### Infrastructure tests

- Prisma constraints and transaction rollback;
- concurrent attempts/verification cannot double-settle;
- provider adapter contract tests using provider sandbox or fixtures derived from official docs;
- secret resolver never exposes secret in read model/logs;
- reconciliation recovers provider-confirmed success after simulated timeout.

### End-to-end acceptance

1. Customer sees only gateway choices valid for their Organization/Branch and Order.
2. Customer can select a choice when policy allows; automatic mode works when permitted.
3. Payment amount exactly matches the trusted server-side payable amount and provider denomination conversion.
4. A provider-confirmed payment succeeds exactly once despite duplicate callbacks.
5. An unknown outcome is reconciled and never blindly charged again through another gateway.
6. A successful payment produces a durable event consumed idempotently by Order.
7. Full/partial refunds respect provider capability and total refundable balance.
8. Organization and Branch configuration inheritance/override behaves exactly as documented.
9. Secrets and sensitive payment data do not appear in API responses, logs, or ordinary database fields.
10. All migrations, tests, type checks, and lint/build checks pass using actual repository scripts.

## 20. Open decisions that block provider-specific or final schema work

The agent must not silently decide these:

1. **First provider:** Which provider is first for the production adapter? Obtain current official docs and sandbox access.
2. **Merchant account commercial model:** Confirm whether Organization-owned accounts may process transactions for all branches under the provider contract, and whether Branch-owned accounts are required for some branches.
3. **Currency and denomination:** Confirm V1 Toman-only semantics and exact provider-side unit conversion.
4. **Payment obligation cardinality:** Confirm one full Payment per Order with retries as Attempts, versus multiple independent payments/split tender.
5. **Order lifecycle integration:** Confirm the exact Order state transition and whether payment success requires an Order command, event consumer, or both.
6. **Payment expiration:** Determine the payment deadline and who owns/extends it (Order vs Payment).
7. **Refund policy:** Who may request refunds, whether approval is required, allowed reasons, partial refund rules, and supported provider capabilities.
8. **Customer choice policy:** Confirm whether customer can always choose among all eligible accounts or only among a subset selected by Organization/Branch policy.
9. **Automatic routing priority:** Confirm lower numeric priority wins and whether health-based selection is V1 or later.
10. **Secret storage:** Identify the actual production secret manager available in deployment. Until then, implement only an abstraction and safe local test adapter.
11. **Provider callback security:** Exact callback signature/token and inquiry protocol are provider-specific and must be derived from official documentation.
12. **Fees/settlement:** Confirm whether gateway fees are absorbed by the business, reported separately, or included in accounting; do not add fees to customer amount without a business decision.
13. **Cash/on-delivery/offline payment:** Explicitly decide whether these are out of scope for Payment V1.

## 21. Definition of done

Payment V1 is not done merely because a gateway redirect works. It is done only when the agreed domain and application workflows, multi-gateway routing, merchant account scope/inheritance, idempotency, server-side verification, failure recovery, refund capability handling, Order integration, security requirements, migrations, and automated tests satisfy the acceptance criteria above.
