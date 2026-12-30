# Payment Bounded Context — Master Architecture & Implementation Specification

**Project:** Tarkhineh  
**Context:** `src/contexts/payment`  
**Document type:** Pre-implementation specification for an AI coding agent  
**Status:** Proposed architecture baseline; provider-specific decisions remain open  
**Version:** 0.3-wallet-choice (2026-12-30)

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
- Centrally managed, Organization-owned Merchant Accounts in V1; Branches do not own separate merchant credentials.
- Organization and Branch routing configuration, with Branch `INHERIT` or `OVERRIDE` behavior.
- Both customer-selected and system-selected automatic gateway routing.
- Wallet-first funding followed by the remaining amount through one online gateway. No other tender combinations are in V1.
- Payment attempts for the online remainder, server-side verification, inquiry/reconciliation, and full/partial refunds.
- Idempotent handling of duplicate client requests, Wallet operations, callbacks, webhooks, and provider responses.
- Clear separation between Payment status and Order status, with success only after full settlement.

The selected provider for the first production adapter has not yet been decided. The first implementation phase SHOULD use a fake/sandbox gateway adapter so that the domain and application workflows can be tested without production credentials.

## 2. Accepted product decisions

The following decisions were explicitly selected for Tarkhineh and MUST be preserved:

1. **Multi-gateway:** support multiple gateway providers; the first production provider is still OPEN.
2. **Dual selection mode:** support both customer-selected and automatic gateway routing.
3. **Organization/Branch routing:** payment routing is configurable at both levels. A Branch uses `INHERIT` or `OVERRIDE`.
4. **Central Merchant Accounts:** Merchant Accounts are Organization-owned and centrally managed in V1. Branch routing entries reference eligible Organization-owned accounts; Branch-owned credentials are out of scope.
5. **Optional Wallet funding:** the customer explicitly opts in or out for each payment. The default is disabled. When enabled, apply the maximum amount that the Wallet service can atomically reserve, capped at the payable total, and send only the remainder through one online gateway. V1 does not allow the customer to enter a custom Wallet amount. When disabled, the full payable amount is collected online. Wallet is the only internal funding source in this combined flow. Cash, pay-on-delivery, offline methods, installments, and arbitrary split tender are out of scope.
6. **Full settlement:** Order is not paid until confirmed Wallet settlement plus confirmed online settlement equals the entire payable amount. Wallet reservation alone is not settlement.
7. **Currency:** Payment domain amounts use integer Toman.
8. **Payment deadline:** timeout is globally configurable at platform level; there is no Organization/Branch override. Exact duration remains OPEN.
9. **Routing and fallback:** automatic routing considers both priority and provider/account health. Both automatic fallback and customer reselection are supported after definitive non-settlement; UNKNOWN outcomes block rerouting.
10. **Fees:** gateway fees are borne by the customer. Exact formula/base and provider/legal permissibility remain OPEN.
11. **Refunds:** both full and partial refunds are supported. An authorized Organization manager must approve every refund before money movement.
12. **Secrets:** environment variables are the selected V1 secret source. Secret values must never be committed, stored as plain database fields, exposed, or logged.
13. **Wallet failure handling:** after a definitive online non-settlement, release the Wallet reservation; a retry performs a fresh reservation. While the gateway result is `UNKNOWN`, retain the reservation and reconcile before any retry/release.
14. **Branch rejection:** when a Branch rejects an already-paid Order, automatically create one Refund request; do not move money until an authorized Organization manager approves it.
15. **Refund source:** a full refund returns each portion to its original source (Wallet portion to Wallet; online portion through the original provider/transaction), subject to provider capability. Partial-refund allocation remains OPEN.
16. **Unified Payment context:** keep Payment as one Bounded Context with internal modules; do not split Gateway, Routing, Funding, Refund or Reconciliation into separate contexts in V1.

The following technical guardrails also apply:

- Payment amount comes from a trusted server-side Order/Price Quote contract, never from a client-supplied amount.
- A browser redirect/callback is not by itself proof of payment; the backend must verify or inquire with the provider.
- External network calls MUST NOT be made while holding a database transaction open.
- Unknown provider outcomes MUST be reconciled before retrying through another gateway.
- Each gateway attempt is pinned to the Organization-owned Merchant Account and provider chosen when the attempt was created.
- All externally visible state transitions, Wallet operations and callback processing must be idempotent.
- Wallet ledger ownership remains in the Wallet bounded context; Payment MUST NOT write Wallet tables directly.

## 2.1 Internal Payment modules

Payment remains one unified Bounded Context in V1. The codebase SHOULD organize its internal responsibilities into cohesive modules such as:

- `Payment`: payment obligation and lifecycle.
- `Gateway`: provider adapters, registry and gateway operations.
- `Routing`: Organization/Branch policy resolution and gateway selection.
- `Funding`: coordination of Wallet contribution and online remainder.
- `Refund`: refund requests, approval and execution.
- `Reconciliation`: recovery of unknown payments/refunds and provider status comparison.

These are internal modules, not separate Bounded Contexts, databases, deployable services or independently owned integration boundaries. Wallet remains a separate Bounded Context and owns its balance and ledger.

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
- Wallet balance and Wallet ledger entries. These belong to the Wallet bounded context; Payment owns only the payment-side allocation/reference and integration workflow.
- User identity or authentication. These belong to `IdentityAccess`.
- RBAC policy storage/evaluation. These belong to `AccessControl`.
- Cardholder data or the bank's internal payment processing.

Payment MUST NOT update tables owned by another Bounded Context directly. Cross-context communication must use application contracts, integration events, or adapters consistent with repository conventions.

## 4. Context topology and dependencies

The Payment Application coordinates the Wallet source through a Wallet-owned port/contract. Wallet balance and ledger operations are not implemented by the Gateway Registry and are not performed through a PSP adapter.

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
| Gateway Provider    | The external payment service provider (PSP/payment facilitator) with its own API protocol. |
| Merchant Account    | An Organization-owned business acceptance account/credential set registered with one provider. |
| Wallet              | The customer's internal stored-value balance, owned and ledgered by the Wallet context. |
| Wallet Allocation   | The amount reserved/settled from Wallet toward a Payment obligation. |
| Payment             | The Payment-context record representing the full payable obligation for an Order. |
| Payment Attempt     | One specific attempt to collect the remaining online amount through one Merchant Account/provider. |
| Gateway Transaction | The provider-side transaction identified by provider references.                                                 |
| Routing Policy      | Rules describing which Merchant Accounts are eligible and how one is selected.                                   |
| Customer Choice     | The customer selects one of the eligible, safe-to-display gateway options.                                       |
| Automatic Routing   | The server selects an eligible Merchant Account using configured routing rules.                                  |
| Refund              | A request to return some or all of a successfully captured payment.                                              |
| Inquiry             | A provider-side status lookup used to resolve an unknown or delayed outcome.                                     |
| Reconciliation      | A controlled process that compares local payment state with provider-side authoritative state.                   |

A Gateway Provider is not a Merchant Account. A provider may technically require or support more than one Merchant Account, but V1 accounts are centrally Organization-owned (not Branch-owned). Prefer one account per Organization/provider pairing unless current official provider requirements justify multiple accounts.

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
  amountInToman: number; // final payable obligation from trusted Order/Quote, including any approved customer-borne fee
  currency: 'TOMAN';
  status: PaymentStatus;
  idempotencyKey: string;
  walletUseEnabled: boolean; // explicit customer opt-in; false means full online payment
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
- A Payment MUST NOT have more than one successful settlement for the same payment obligation.
- A Payment becomes `SUCCEEDED` only when the Wallet-settled amount plus the online-settled amount equals the full payable obligation.
- A successful payment MUST NOT transition back to pending or failed.
- The Wallet reservation alone, or the online gateway portion alone, MUST NOT mark the Payment/Order as paid when the other required portion remains unsettled.
- A payment with an unresolved attempt outcome MUST NOT be treated as failed or automatically rerouted.
- Payment status and Order status are independent state machines.
- Version/concurrency protection MUST prevent conflicting terminal transitions.

**V1 accepted funding model:** one full-payment obligation per Order. Apply available Wallet funds first, up to the payable amount; initiate an online gateway attempt only for the remaining amount. If Wallet covers the full amount, no gateway attempt is needed. If Wallet does not cover the full amount, the Wallet portion and online remainder together must settle the obligation. Retries of the online remainder are represented as separate PaymentAttempts.

This is a narrowly defined Wallet + online funding split, not generic split tender. Cash, pay-on-delivery, offline methods, installments and combinations of multiple online gateways for one settlement are out of scope.

**Wallet integration constraint:** Wallet owns its balance and ledger. Payment must use a Wallet-owned application contract/port for reserve/hold, capture/confirm, release and (where applicable) credit operations. The implementation agent MUST inspect the actual Wallet context before finalizing this contract and MUST NOT write Wallet persistence directly.

**Accepted orchestration behavior:** when the customer opts in, reserve the maximum amount the Wallet service can safely reserve before initiating the online remainder; after a definitive gateway non-settlement, release the reservation. A retry performs a fresh reservation using the customer's current preference and the Wallet service's current reservable balance. If the gateway outcome is `UNKNOWN`, retain the reservation until inquiry/reconciliation resolves the transaction. After verified gateway success, confirm/capture the Wallet reservation through the Wallet contract. Exact API capabilities and idempotent operation semantics must be verified against the actual Wallet context.

### 6.2 Wallet funding allocation

The Payment model must persist or otherwise durably reference the source-level funding allocation. The exact persistence shape is subject to the repository's Wallet contract, but it must represent at least:

- total payable amount in Toman;
- amount reserved/settled from Wallet;
- remaining amount assigned to the online gateway;
- Wallet reservation/operation reference and normalized state;
- amount successfully settled by the online gateway;
- enough source-level history to reconcile and later refund each funding source without double-crediting.

The implementation may model this as a Payment allocation entity/value object and/or a separate persistence record. Do not duplicate the Wallet ledger or create cross-context foreign keys unless existing repository conventions require them.

Invariants:

- If `walletUseEnabled = false`, Wallet contribution is zero and the full payable amount is online.
- If `walletUseEnabled = true`, reserve the maximum amount the Wallet service can atomically reserve, capped at the payable amount; V1 has no custom customer-entered Wallet amount.
- The actual successfully reserved amount, not a stale balance query, determines the online gateway remainder.
- Online gateway amount equals the remaining payable amount after the Wallet allocation.
- If the remaining online amount is zero, no PaymentAttempt is created.
- If online amount is positive, each PaymentAttempt uses exactly that remaining amount and exactly one Gateway Provider/Merchant Account.
- A Payment is `SUCCEEDED` only when confirmed Wallet settlement plus confirmed online settlement equals the full payable amount.
- Reserved Wallet funds are not yet settled funds and do not make an Order paid.
- Wallet operations and Payment updates must be idempotent and recoverable across process failures.

### 6.3 PaymentAttempt entity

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
- Amount/currency are copied from the Payment's online funding allocation (the remaining amount after Wallet allocation) and cannot be changed by provider callback input.
- Provider transaction identifiers MUST be unique within the correct provider/account namespace when present.
- Duplicate callbacks or verification responses MUST be idempotent.
- An `UNKNOWN` attempt outcome requires inquiry/reconciliation; it is not equivalent to failure.
- A new attempt MUST NOT be created while a previous attempt is `UNKNOWN` unless provider inquiry or an approved risk policy establishes that no charge occurred.
- Provider raw responses MUST be sanitized before persistence or logging.

### 6.4 MerchantAccount aggregate root

Suggested fields:

```ts
interface MerchantAccountFields {
  id: string;
  organizationId: string;
  ownerType: 'ORGANIZATION';
  ownerBranchId: null;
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

- V1 Merchant Accounts are Organization-owned; `ownerBranchId` is always null.
- Branches do not own or register separate Merchant Account credentials in V1.
- An Organization-owned Merchant Account is usable by a Branch only where the provider agreement and Organization policy permit it.
- Branch `INHERIT`/`OVERRIDE` applies to routing entries, not Merchant Account ownership.
- Credentials are resolved through the environment-variable-backed `PaymentSecretResolverPort` selected for V1. Merchant Account metadata may hold only a logical variable reference/key; plaintext values MUST NOT be stored in the database, returned by queries, written to logs, or committed to source control.
- A Merchant Account must be active and in the correct environment before it can be routed.
- Provider capabilities must be checked before offering operations such as partial refund or inquiry.

The database may store provider-specific non-secret metadata required for operation, but it must not store card PAN, CVV/CVC, PIN, or other prohibited cardholder authentication data.

### 6.5 PaymentRoutingPolicy aggregate root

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
  routingStrategy: 'PRIORITY_AND_HEALTH';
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
- Automatic routing must consider both configured priority and current provider/account health. Do not implement priority-only routing as the final behavior.
- The health signals, observation window, unhealthy thresholds, how health combines with priority, and tie-breaking are OPEN and must be explicitly documented before implementation.
- Lower numeric priority winning is still a proposed convention until confirmed.
- Routing entries may refer only to Merchant Accounts owned by the same Organization and valid for the effective Branch scope.

### 6.6 Refund aggregate root

Suggested fields:

```ts
interface RefundFields {
  id: string;
  organizationId: string;
  paymentId: string;
  amountInToman: number;
  status: RefundStatus;
  idempotencyKey: string;
  reason: string | null;
  requestedBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  version: number;
  requestedAt: Date;
  completedAt: Date | null;
}

interface RefundSourceAllocation {
  id: string;
  refundId: string;
  sourceType: 'WALLET' | 'GATEWAY';
  amountInToman: number;
  walletOperationReference: string | null;
  paymentAttemptId: string | null;
  merchantAccountId: string | null;
  providerRefundId: string | null;
  status: RefundStatus;
}
```

Refund invariants:

- Refund amount must be positive.
- Both full and partial refunds are supported, subject to the capability of the source/provider being refunded.
- Every refund must be approved by an authorized Organization manager before money movement begins.
- Refunds may reference only successfully settled funding allocations/attempts, subject to Wallet/provider semantics.
- Sum of successful refunds MUST NOT exceed the successfully settled amount.
- Pending/unknown refunds reserve refundable capacity until reconciled so concurrent requests cannot over-refund.
- Refunds must preserve the original Wallet/Gateway source allocation through source-level refund allocation records.
- A full refund returns the Wallet-funded portion to Wallet and the online portion through the original provider/transaction, subject to provider capabilities.
- A Wallet-only payment may have no PaymentAttempt; therefore a Refund must not require a non-null gateway attempt/account reference at the aggregate root.
- Partial-refund allocation between Wallet and Gateway remains OPEN. Do not implement partial refunds until a deterministic policy is approved.
- Refund operations are idempotent.
- Provider-specific refund references are unique in the appropriate namespace.

### 6.7 What is not a Domain entity

- Gateway adapters are Infrastructure implementations, not entities.
- Gateway Registry is an Application/Infrastructure abstraction, not a persisted business aggregate.
- Raw callback DTOs are Presentation/Infrastructure data, not Domain entities.
- Provider secrets are handled through a secret resolver; they are not Value Objects or plain Domain fields.

## 7. Status models and state transitions

The exact final enum names must be aligned with established repository conventions. The following are recommended V1 states.

### 7.1 PaymentStatus

- `PENDING`: payment obligation exists and may be attempted/retried.
- `PROCESSING`: a Wallet allocation is reserved awaiting the online remainder, or an online attempt is in progress/awaiting provider resolution; this is not a paid state.
- `SUCCEEDED`: the full payable amount was settled across the confirmed Wallet and online funding allocations (or Wallet alone when it covers the full amount).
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

- `REQUESTED` (awaiting Organization-manager approval)
- `APPROVED` (approval recorded; execution may begin)
- `REJECTED` (approval denied; no money movement)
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

- V1 domain money uses integer Toman. This is an accepted product decision; align it with the actual Order/Price Quote contract during the repository audit.
- Floating point arithmetic MUST NOT be used for amounts.
- Every amount must carry an explicit currency/unit contract.
- Provider-specific conversions (for example, if a provider API expects a different denomination) belong in that provider's adapter and must be covered by tests.
- Conversion must be explicit, reversible where appropriate, overflow-safe, and based on current official provider documentation.
- Never assume all providers use the same unit or rounding convention.
- Amount sent to provider, amount verified from provider, and local Payment amount must be compared under the provider's documented unit semantics.

**OPEN:** Confirm that the Order/Price Quote contract uses the same integer-Toman semantics and determine each provider's required unit conversion/rounding rules from its official documentation.

### 8.1 Global payment deadline

- The payment timeout is a platform-wide configuration value; Organizations and Branches cannot override it in V1.
- Resolve the global timeout when a Payment is created and materialize the resulting deadline as the Payment's `expiresAt`.
- Wallet reservations and the online remainder share the Payment expiry lifecycle; expiry must trigger the approved Wallet release/compensation workflow.
- The exact duration/default and whether changing the global value affects already-created Payments remain OPEN. Do not hard-code a duration or retroactively alter existing deadlines without an explicit rule.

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

- Automatic V1 routing must consider both configured priority and gateway/account health.
- The precise algorithm, health signals, thresholds, evaluation window, ordering and tie-breaking are OPEN; the implementation agent must not silently invent them.
- Selection must be deterministic for a given policy and candidate/health snapshot.
- A candidate must be eligible, active and healthy enough under the approved policy before selection.
- Both automatic fallback to another eligible gateway and customer reselection are supported after a definitive failure/unavailability that proves the previous attempt did not settle.
- An unresolved `UNKNOWN` attempt blocks both automatic fallback and customer reselection until inquiry/reconciliation resolves it.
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
3. Load the trusted Order payment snapshot and immutable Price Quote from the Order contract. The client never supplies the authoritative amount.
4. Confirm the Order is in a payable state and determine the final payable amount, including any approved customer-visible fee supplied by the trusted quote/fee contract.
5. Read the customer's Wallet availability through the Wallet-owned contract only when the customer has explicitly opted in; do not read Wallet tables directly.
6. If Wallet use is disabled, set Wallet contribution to zero. If enabled, reserve the maximum amount the Wallet contract can atomically reserve, capped at the payable amount. Derive the online remainder from the amount actually reserved, not from the earlier balance read.
7. Resolve effective Organization/Branch routing policy for the online remainder. If the remainder is zero, no gateway selection or PaymentAttempt is needed.
8. Validate customer-selected option or perform automatic routing using both priority and health.
9. In a short local Unit of Work, create/reuse the Payment, persist its funding-allocation intent and idempotency mapping, then commit. Do not call the Wallet service while this local transaction is open.
10. Call the Wallet-owned reserve/hold operation outside the Payment database transaction using a stable idempotency key.
11. Persist the Wallet reservation result/reference in a new short local transaction. If reservation is definitively rejected, do not start the online attempt.
12. If an online remainder exists, create a PaymentAttempt for exactly that remainder in a short local transaction, commit, and call the selected provider adapter outside the transaction.
13. Verify the gateway result server-to-server. On confirmed online success, confirm/capture the Wallet reservation through the Wallet contract (outside the Payment transaction), then persist the confirmed source outcomes. Mark Payment successful and publish the durable full-settlement event only when both sources are confirmed settled.
14. On definitive online non-settlement, release the Wallet reservation. If the customer retries, create a fresh reservation using the then-current Wallet availability and customer preference. On an UNKNOWN gateway outcome, retain the current reservation and reconcile before retrying, releasing or capturing.
15. If Wallet alone covers the full payable amount, confirm/capture Wallet settlement outside the Payment transaction, persist the confirmed result, and mark Payment successful without a gateway attempt.
16. Return only safe payment/redirect state to the client.

Never hold a Payment database transaction open across Wallet or provider network calls. Wallet orchestration must be idempotent and recoverable; validate the exact reservation/capture semantics against the real Wallet contract before implementation.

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

1. Authorize the requester and create the refund request.
2. Require approval by an authorized Organization manager before any money movement.
3. Load the fully settled Payment and its source-level Wallet/Gateway allocation.
4. Check remaining refundable amount and provider/Wallet capabilities for the requested full or partial refund.
5. For a full refund, allocate each source portion back to its original source. For a partial refund, block execution until the approved partial source-allocation policy is defined.
6. Enforce idempotency and reserve refund capacity transactionally.
7. Call the Gateway and/or Wallet contract outside the local DB transaction.
8. Persist success/failure/unknown outcome per source and aggregate Refund state.
9. Reconcile unknown outcomes before allowing additional refunds beyond safely available capacity.
10. Publish durable refund events after state changes.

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
  payableAmountInToman: number; // includes the approved customer-borne fee, if applicable
  currency: 'TOMAN';
  // Wallet balance is obtained from the Wallet contract, not this Order snapshot.
  // Fee amount/basis must be explicit in the trusted payable contract.
  paymentEligible: boolean;
  orderVersion: number;
}
```

This is a conceptual contract. The agent must adapt it to the real Order/Price Quote model and avoid duplicating financial calculation logic.

### 12.2 Payment success and Order

- Payment records verified outcomes for each funding source.
- Payment publishes a durable integration event such as `PaymentSucceeded` only after the Wallet-settled amount plus online-settled amount equals the full payable amount.
- Order consumes the event idempotently and applies its own state transition/policy.
- Payment MUST NOT directly set Order status to `CONFIRMED`, `ACCEPTED`, or any other Order-owned state.
- A successful payment does not automatically imply the branch has accepted or begun preparing the order.
- Exact Order transition after payment success is **OPEN** and must be aligned with existing Order lifecycle.

### 12.3 Payment failure/cancellation/expiry and Branch rejection

Payment publishes the appropriate durable event where Order needs to react. Order owns its rejection/cancellation state transition. When Order reports that a Branch rejected an already-paid Order, Payment must create exactly one Refund request idempotently. The request stays pending until an authorized Organization manager approves it; no automatic money movement occurs. Payment must not unilaterally reject or cancel the Order.

### 12.4 Quote immutability

Payment must be tied to the exact Price Quote/order amount it was created for. If an Order is repriced or its payable amount changes, do not silently mutate an existing Payment or Attempt. Define an explicit cancellation/expiry/new-payment flow with Order.

## 13. Persistence, transaction and concurrency requirements

The final Prisma schema must follow the repository's schema-file and migration conventions. Do not create migrations before reviewing existing conventions.

Suggested logical tables:

- `Payment`
- `PaymentAttempt`
- `MerchantAccount`
- `PaymentRoutingPolicy`
- Wallet funding-allocation/reference persistence (exact shape depends on the Wallet contract)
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

- create/reuse Payment + create Wallet funding-allocation intent + idempotency record;
- create PaymentAttempt for the online remainder only, when the remainder is greater than zero;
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
- Merchant Account management must enforce Organization ownership and Organization-level administrative permissions.
- Branch administrators may manage only their Branch routing configuration when authorized; they do not own or manage Merchant Account credentials in V1.
- Branch routing configuration may reference only centrally managed Organization Merchant Accounts that the Organization policy and provider agreement permit for that Branch.
- Credentials must be fetched through a `PaymentSecretResolverPort` backed by environment variables in V1. Merchant Account metadata may store only the logical environment-variable reference/key, never the value.
- Do not return environment-variable names/references or credential values from public/read APIs. Never log them.
- Local `.env` files must be excluded from source control. Production deployment must inject environment variables securely.
- Environment-variable management is an accepted V1 choice but creates an operational risk for dynamically managed multi-Organization/provider credentials; document provisioning and rotation procedures before production rollout.
- Do not silently replace environment variables with a secret manager; seek an explicit product decision if the approach must change.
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

- create/update/deactivate Organization-owned Merchant Accounts;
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
- Organization ownership invariants for MerchantAccount;
- INHERIT/OVERRIDE resolution rules;
- deterministic routing using the approved combination of priority and provider/account health;
- no over-refund, including concurrent/pending refund capacity;
- every refund requires Organization-manager approval and source-level Wallet/Gateway allocation is preserved;
- full refund restores funds to their original Wallet/Gateway sources; partial-refund allocation remains OPEN;
- Branch rejection of a paid Order creates exactly one pending Refund request;
- immutable provider/account pinning on attempts.

### Application tests

- amount is loaded from trusted Order contract and client amount is ignored/rejected;
- Customer opt-in controls Wallet use: disabled means zero Wallet contribution; enabled means the maximum atomically reservable amount (capped at payable total) is applied, and only the remainder is sent online;
- Wallet-only payment settles without creating a gateway attempt;
- PaymentSucceeded is emitted only after full settlement;
- customer-selected option is revalidated;
- automatic routing chooses a deterministic eligible account;
- inactive/wrong-scope account is rejected;
- duplicate idempotency request returns original result;
- same idempotency key with different payload conflicts;
- provider call occurs outside database transaction;
- timeout results in UNKNOWN and does not trigger blind failover or customer reselection;
- definitive gateway failure supports the approved automatic fallback and customer reselection paths;
- definitive online failure releases Wallet reservation, UNKNOWN retains it until reconciliation, and retry creates a fresh reservation;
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
2. Customer can explicitly opt in/out of Wallet use; when off, no Wallet funds are touched.
3. When on, maximum reservable Wallet funds are applied and only the remaining amount goes online.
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
2. **Merchant-account legal scope:** Confirm whether the Organization's central account may process payments for every relevant Branch under the provider contract.
3. **Order denomination:** Confirm the Order/Price Quote contract uses integer Toman and document provider-specific unit conversion/rounding.
4. **Wallet contract and saga:** Inspect the Wallet context/API and confirm reservation, capture, release, idempotency and compensation behavior. Payment must not implement against guessed Wallet APIs.
5. **Order lifecycle:** Confirm exact payable Order state(s) and post-full-settlement transition. Branch rejection of an already-paid Order already has an accepted policy: automatically create a Refund request pending Organization-manager approval.
6. **Global deadline:** Confirm the global timeout duration and whether changes affect already-created Payment records.
7. **Partial Wallet/Gateway refunds:** Decide the deterministic allocation rule for partial refunds. Full refunds already return each source's original contribution.
8. **Customer choice:** Confirm whether the customer can choose from all eligible gateways or only among a configured subset.
9. **Priority + health algorithm:** Confirm health signals, thresholds, observation window, weighting/ordering, tie-breaking and whether lower numeric priority wins.
10. **Environment-variable operations:** Define how per-provider/per-Organization values are provisioned and rotated in each deployment environment; secret storage via environment variables is already selected for V1.
11. **Provider callback security:** Derive callback signature/token and inquiry protocol from the first provider's official docs.
12. **Customer-borne fees:** Confirm the exact fee formula/base, where it is represented in the trusted quote, and validate legal/provider-contract permissibility.
13. **Refund operations:** Confirm supported reasons/approval evidence and the exact application workflow around the already-required Organization-manager approval.
14. **Provider partial refunds:** Confirm the selected provider's partial-refund capabilities; expose the feature only where supported.

## 21. Definition of done

Payment V1 is not done merely because a gateway redirect works. It is done only when the agreed domain and application workflows, multi-gateway routing, merchant account scope/inheritance, idempotency, server-side verification, failure recovery, refund capability handling, Order integration, security requirements, migrations, and automated tests satisfy the acceptance criteria above.
