# Pricing Bounded Context (V1) — Master Architecture

## 1. Pricing Context Responsibilities

The **Pricing** Bounded Context (`src/contexts/pricing`) is the **single authoritative owner of monetary calculations** across the Tarkhineh backend. It owns:

- Effective unit price resolution rules (base price vs. branch-specific price override)
- Line item monetary calculations
- Subtotal aggregation for orderable items
- Configurable branch tax calculation and taxable base rules
- Configurable additional charges (packaging, delivery, service, other) and fulfillment-based applicability
- Centralized integer monetary rounding (`BigInt` rational division)
- Structured `PriceBreakdown` assembly and invariant verification
- Transient and persisted immutable `PriceQuote` generation

Pricing does **not** own menu catalog items, menu base prices, branch price overrides, cart lifecycle, order lifecycle, or promotional campaigns/discounts.

---

## 2. Pricing V1 Scope

Pricing V1 implements all twelve core capabilities:

1. **Base Price Resolution** from Menu source data (`basePriceInToman`).
2. **Branch-Specific Pricing** via `priceOverrideInToman` resolution.
3. **Effective Price Calculation** (`EffectivePriceResolutionPolicy`).
4. **Line Item Calculation** (`PricedLineItem`, `UnitPrice * Quantity`).
5. **Subtotal Calculation** (sum of `includedInSubtotal` orderable line totals).
6. **Cart Price Calculation** (via `PricingQuoteService.calculateCartQuote` consumed by Cart).
7. **Tax Calculation** (explicit `TaxRate` in basis points `0..10000` and explicit `TaxCalculationBasis`).
8. **Additional Charges Calculation** (`BranchChargeRule`, `AppliedCharge`, explicit fulfillment applicability).
9. **Price Breakdown** (`PriceBreakdown` with full component traceability).
10. **Price Validation** (strict domain invariants across money, quantities, rates, duplicates, and totals).
11. **Price Rounding** (`RoundingPolicy` supporting `HALF_UP`, `HALF_EVEN`, `FLOOR`, `CEIL`).
12. **Price Quote Generation** (`PriceQuote` transient calculation and persisted `ISSUED` immutable snapshots).

---

## 3. Architectural Boundaries

| Bounded Context | Owns | Interaction with Pricing |
|---|---|---|
| **Menu** | `MenuItem.basePrice`, `BranchMenuItem.priceOverride`, status, availability | Exports `PUBLIC_BRANCH_MENU_ITEM_LOOKUP` consumed by Pricing's `MenuContextPricingMenuReadAdapter` |
| **Pricing** | Price resolution rules, `BranchPricingPolicy`, `PriceQuote`, monetary calculations | Exports `PRICING_QUOTE_SERVICE` consumed by Cart (and future Order) |
| **Cart** | Cart aggregate, items, quantities, guest/customer sessions | Supplies item IDs, quantities, branch ID to `CART_PRICING_PORT` (`PricingContextCartPricingAdapter`); `CartReadModelAssembler` contains no monetary arithmetic |
| **Access Control** | Roles, permissions, authorization evaluation | Exports `ACCESS_CONTROL_AUTHORIZATION` consumed by `PricingPolicyAuthorizationAdapter` |
| **Order (Not Implemented)** | Order lifecycle and records | Will consume `PRICING_QUOTE_SERVICE.issueOrderQuote` at checkout |
| **Promotion (Future)** | Campaigns, coupons, discount eligibility and stacking | Separate future Bounded Context; not implemented in V1 |

Dependency direction is strictly acyclic: `Cart -> Pricing -> Menu` and `Pricing -> AccessControl`. Pricing Domain (`src/contexts/pricing/domain`) has zero framework, Prisma, HTTP, Redis, or BullMQ dependencies.

---

## 4. Domain Model, Aggregates, Entities, and Value Objects

### Aggregates and Entities
- **`BranchPricingPolicy`** (`src/contexts/pricing/domain/entities/branch-pricing-policy.entity.ts`):
  - Aggregate Root scoped to `(organizationId, branchId)` (`branchId` unique).
  - Holds `taxRate: TaxRate`, `taxCalculationBasis: TaxCalculationBasis`, `roundingMode: RoundingMode`, `chargeRules: readonly BranchChargeRule[]`, optimistic `version`, and timestamps.
  - Provides `BranchPricingPolicy.defaultForBranch(...)` returning a transient zero-tax, zero-charge baseline when no policy is persisted.
  - Evaluates applicable charges via `resolveApplicableCharges(...)` and validates `explicitCharges`.
- **`PriceQuote`** (`src/contexts/pricing/domain/entities/price-quote.entity.ts`):
  - Immutable Aggregate Root representing a calculated or issued quote snapshot.
  - Holds `id`, `organizationId`, `branchId`, `purpose` (`CART_PREVIEW | ORDER_CHECKOUT | MANUAL_QUOTE`), `fulfillmentType` (`UNSPECIFIED | DELIVERY | PICKUP | DINE_IN`), `requestedByUserId`, `cartId`, `lines`, `breakdown`, `status` (`CALCULATED | ISSUED`), and `createdAt`.
  - Enforces line uniqueness, orderable count consistency, subtotal equality invariant, and `ORDER_CHECKOUT` non-empty orderable items invariant.

### Value Objects
- **`Money`** (`money.vo.ts`): Non-negative safe integer in `TOMAN` (`0..Number.MAX_SAFE_INTEGER`). Uses `BigInt` internally for addition/multiplication overflow checks and rejects negative results.
- **`UnitPrice`** (`unit-price.vo.ts`): Strictly positive safe integer in `TOMAN` (`> 0`).
- **`PricingQuantity`** (`pricing-quantity.vo.ts`): Strictly positive safe integer quantity (`> 0`).
- **`TaxRate`** (`tax-rate.vo.ts`): Integer basis points `0..10000` (`100 bps = 1%`). Uses `BigInt` multiplication and delegates rounding to `RoundingPolicy`.
- **`ResolvedUnitPrice`** (`resolved-unit-price.vo.ts`): Preserves `basePrice`, `branchOverridePrice`, `effectivePrice`, and `source` (`BASE_PRICE | BRANCH_OVERRIDE`).
- **`PricedLineItem`** (`priced-line-item.vo.ts`): Line item holding quantity, optional `ResolvedUnitPrice`, optional `lineTotal`, `isOrderable`, `includedInSubtotal`, and `unavailableReason`.
- **`AppliedCharge`** (`applied-charge.vo.ts`): Validated charge (`code`, `type`, `label`, `amount`, `taxable`) applied to a quote.
- **`BranchChargeRule`** (`branch-charge-rule.vo.ts`): Configured branch rule with `applicability` (`ALWAYS | DELIVERY_ONLY | PICKUP_ONLY | DINE_IN_ONLY | EXPLICIT_ONLY`) and `isEnabled`.
- **`TaxSummary`** (`tax-summary.vo.ts`): Records `taxRate`, `basis`, `roundingMode`, `taxableAmount`, and `taxAmount`, verifying exact calculation match.
- **`PriceBreakdown`** (`price-breakdown.vo.ts`): Verified decomposition of `itemsSubtotal`, `charges`, `chargesTotal`, `taxSummary`, `finalTotal`, and item counts.

### Domain Policies and Domain Service
- **`EffectivePriceResolutionPolicy`** (`effective-price-resolution.policy.ts`): Applies branch override precedence (`priceOverrideInToman ?? basePriceInToman`).
- **`RoundingPolicy`** (`rounding.policy.ts`): Centralizes `BigInt` rational rounding for `HALF_UP`, `HALF_EVEN`, `FLOOR`, and `CEIL`.
- **`PricingCalculationDomainService`** (`pricing-calculation.domain-service.ts`): Pure stateless Domain service orchestrating the complete calculation flow.

---

## 5. Pricing Calculation Flow

1. **Input & Branch Validation**: Validates `fulfillmentType`, rejects duplicate `branchMenuItemId`s, validates `PricingQuantity`, and checks single-branch/organization consistency.
2. **Offering Resolution**:
   - In `CART_PREVIEW` (`allowNonOrderableItems: true`): missing offerings become unresolved lines (`lineTotal = null`, `includedInSubtotal = false`); existing non-orderable offerings keep resolved unit/line prices (`includedInSubtotal = false`).
   - In strict mode (`allowNonOrderableItems: false`, e.g., `ORDER_CHECKOUT`): missing or non-orderable offerings throw `PricingOfferingNotFoundError` or `PricingOfferingNotOrderableError`.
3. **Effective Unit Price & Line Total**: `EffectivePriceResolutionPolicy.resolve` -> `effectivePrice.toMoney().multiplyByInteger(quantity)`.
4. **Subtotal Aggregation**: Sums `lineTotal` for lines with `includedInSubtotal === true`.
5. **Additional Charges**: If `orderableItemsCount > 0`, evaluates enabled `BranchChargeRule`s matching `fulfillmentType` and merges validated `explicitCharges` by `code`. If `orderableItemsCount === 0`, no charges apply (while still validating `explicitCharges` inputs).
6. **Taxable Base & Tax Calculation**:
   - `ITEMS_SUBTOTAL`: `taxableAmount = itemsSubtotal`
   - `SUBTOTAL_AND_TAXABLE_CHARGES`: `taxableAmount = itemsSubtotal + sum(taxable charges)`
   - Computes `taxAmount` via `TaxRate.calculateTaxAmount(taxableAmount, roundingMode)`.
7. **Final Total & Quote**: `finalTotal = itemsSubtotal + chargesTotal + taxAmount`, assembled into `PriceBreakdown` and `PriceQuote`.

---

## 6. Application Use Cases, CQRS, Ports, and Adapters

### Commands and Handlers
- `UpsertBranchPricingPolicyCommand` / `UpsertBranchPricingPolicyHandler`: Authorizes actor via `PRICING_POLICY_AUTHORIZATION_PORT`, verifies branch ownership via `PRICING_MENU_READ_PORT`, creates or updates `BranchPricingPolicy` with optimistic locking, and logs via `LOGGER_PORT`.
- `IssuePriceQuoteCommand` / `IssuePriceQuoteHandler`: Delegates to `PricingQuoteApplicationService.issueQuote` to recalculate fresh prices and persist an `ISSUED` `PriceQuote` snapshot.

### Queries and Handlers
- `GetBranchPricingPolicyQuery` / `GetBranchPricingPolicyHandler`: Returns persisted policy (`isConfigured: true`) or transient zero-tax/zero-charge baseline (`isConfigured: false`).
- `PreviewPriceQuoteQuery` / `PreviewPriceQuoteHandler`: Executes stateless calculation via `PricingQuoteApplicationService.previewQuote` without database writes.
- `GetPriceQuoteByIdQuery` / `GetPriceQuoteByIdHandler`: Loads persisted `PriceQuote` and authorizes either the requesting owner (`requestedByUserId`) or an authorized branch reader.

### Ports and Adapters
- `PRICING_MENU_READ_PORT` -> `MenuContextPricingMenuReadAdapter` (adapts Menu's `PUBLIC_BRANCH_MENU_ITEM_LOOKUP`)
- `BRANCH_PRICING_POLICY_REPOSITORY_PORT` -> `PrismaBranchPricingPolicyRepository`
- `PRICE_QUOTE_REPOSITORY_PORT` -> `PrismaPriceQuoteRepository`
- `PRICING_POLICY_AUTHORIZATION_PORT` -> `PricingPolicyAuthorizationAdapter` (uses `ACCESS_CONTROL_AUTHORIZATION`)
- Public contract: `PRICING_QUOTE_SERVICE` -> `PricingQuoteApplicationService`

---

## 7. Persistence Models (`prisma/models/pricing.prisma`)

Migration: `prisma/migrations/20261216160702_add_pricing_context/migration.sql`

- **`BranchPricingPolicy`**: `id`, `organizationId`, `branchId` (unique), `currency`, `taxRateBps`, `taxCalculationBasis`, `roundingMode`, `version`, `createdAt`, `updatedAt`.
- **`BranchPricingChargeRule`**: child of `BranchPricingPolicy` (`onDelete: Cascade`), `@@unique([policyId, code])`, `amountInToman BigInt`, `type`, `applicability`, `taxable`, `isEnabled`.
- **`PriceQuote`**: immutable snapshot header (`id`, `organizationId`, `branchId`, `purpose`, `fulfillmentType`, `requestedByUserId`, `cartId`, `status`, `currency`, `itemsSubtotalInToman BigInt`, `chargesTotalInToman BigInt`, `taxRateBps`, `taxCalculationBasis`, `roundingMode`, `taxableAmountInToman BigInt`, `taxAmountInToman BigInt`, `finalTotalInToman BigInt`, counts, `createdAt`).
- **`PriceQuoteLine`**: child of `PriceQuote` (`onDelete: Cascade`), `@@unique([quoteId, branchMenuItemId])`, `lineOrder`, nullable `BigInt` unit/override/effective/line prices when unresolved.
- **`PriceQuoteCharge`**: child of `PriceQuote` (`onDelete: Cascade`), `@@unique([quoteId, code])`, `chargeOrder`, `amountInToman BigInt`.

PostgreSQL `CHECK` constraints enforce non-negative amounts, `taxRateBps BETWEEN 0 AND 10000`, positive `version` and `quantity`, and `finalTotalInToman = itemsSubtotalInToman + chargesTotalInToman + taxAmountInToman`.

---

## 8. Cross-Context Integration

- **Menu**: `PublicBranchMenuItemLookupItem` exposes `basePriceInToman` and `priceOverrideInToman` (while keeping `effectivePriceInToman` for existing lookup consumers). Pricing consumes raw base and override prices and resolves effective prices in `EffectivePriceResolutionPolicy`.
- **Cart**:
  - `CartMenuOffering` and `MenuContextCartMenuReadAdapter` no longer expose or forward pricing data.
  - `CartReadModelAssembler` injects `CART_PRICING_PORT` (`PricingContextCartPricingAdapter` -> `PRICING_QUOTE_SERVICE`).
  - `CartReadModel` and `CartResponseDto` compose `unitPriceInToman`, `lineTotalInToman`, `subtotalInToman`, and `pricing` (`quoteId`, `currency`, `subtotalInToman`, `chargesTotalInToman`, `taxInToman`, `totalInToman`, `charges`, `tax`) directly from Pricing.
- **Order (Planned)**: When the Order Bounded Context is introduced, Order checkout will call `PRICING_QUOTE_SERVICE.issueOrderQuote(...)` to compute fresh prices against Menu and BranchPricingPolicy and persist an immutable `ISSUED` `PriceQuote` snapshot referenced by the Order.

---

## 9. HTTP Endpoints, Configuration, and Errors

### Endpoints
- `GET /organizations/:organizationId/branches/:branchId/pricing-policy` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — requires `organization.branches.read` or `branch.dashboard.read`.
- `PUT /organizations/:organizationId/branches/:branchId/pricing-policy` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — requires `organization.branches.update` or `branch.profile.update`.
- `POST /pricing/quotes/preview` (`@Auth(AuthType.None)`) — stateless calculation preview.
- `POST /pricing/quotes` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — persists an `ISSUED` quote snapshot.
- `GET /pricing/quotes/:quoteId` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — owner or branch reader retrieval.

### Configuration
Pricing V1 requires **no** additional environment variables in `src/config/env.schema.ts`; tax rates, calculation basis, rounding modes, and charges are persisted per branch in `BranchPricingPolicy` or passed explicitly per quote request.

### Error Handling
- Domain errors extend `DomainError` (`PRICING.*` error codes) and map via `GlobalHttpExceptionFilter` + `http-error-mapper.ts` (`422` for `BUSINESS_RULE`, `404` for `PricingOfferingNotFoundError`, `409` for `PricingBranchMismatchError`).
- Application errors extend `ApplicationError`: `PricingBranchNotFoundError` (`404`), `BranchPricingPolicyNotFoundError` (`404`), `PriceQuoteNotFoundError` (`404`), `BranchPricingPolicyConcurrencyConflictError` (`409`), `PricingForbiddenError` (`403`).
