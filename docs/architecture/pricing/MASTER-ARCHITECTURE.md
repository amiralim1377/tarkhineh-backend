# Pricing Bounded Context (V1) — Master Architecture

## 1. Pricing Context Responsibilities

The **Pricing** Bounded Context (`src/contexts/pricing`) is the **single authoritative owner of monetary calculations** across the Tarkhineh backend. It owns:

- Effective unit price resolution rules (base price vs. branch-specific price override)
- Line item monetary calculations
- Subtotal aggregation for orderable items
- Configurable branch tax calculation and taxable base rules (no caller overrides permitted)
- Configurable additional charges (packaging, delivery, service, other) and fulfillment-based applicability
- Centralized integer monetary rounding (`BigInt` rational division)
- Structured `PriceBreakdown` assembly and invariant verification
- Transient preview calculation and persisted immutable `PriceQuote` issuance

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
7. **Tax Calculation** (explicit `TaxRate` in basis points `0..10000` and explicit `TaxCalculationBasis`, derived solely from the branch's `BranchPricingPolicy`).
8. **Additional Charges Calculation** (`BranchChargeRule`, `AppliedCharge`, explicit fulfillment applicability).
9. **Price Breakdown** (`PriceBreakdown` with full component traceability).
10. **Price Validation** (strict domain invariants across money, quantities, rates, duplicates, requested/resolved offering identity, charge override prevention, policy configuration on issued quotes, and totals).
11. **Price Rounding** (`RoundingPolicy` supporting `HALF_UP`, `HALF_EVEN`, `FLOOR`, `CEIL`).
12. **Price Quote Generation** (`PriceQuote` transient calculation with `CALCULATED` status and persisted `ISSUED` immutable snapshots).

---

## 3. Architectural Boundaries

| Bounded Context | Owns | Interaction with Pricing |
|---|---|---|
| **Menu** | `MenuItem.basePrice`, `BranchMenuItem.priceOverride`, catalog metadata (`nameFa`, `nameEn`, `imageId`), canonical orderability state (`isOrderable`, `unavailableReason`) | Exports `PUBLIC_BRANCH_MENU_ITEM_LOOKUP` consumed by `MenuContextPricingMenuReadAdapter` |
| **Pricing** | Price resolution rules, `BranchPricingPolicy`, `PriceQuote`, monetary calculations, quote line orderability & breakdown | Exports `PRICING_QUOTE_SERVICE` consumed by Cart (and future Order) |
| **Cart** | Cart aggregate, items, quantities, guest/customer sessions, display composition | Supplies item IDs, quantities, branch ID to `CART_PRICING_PORT` (`PricingContextCartPricingAdapter`); consumes authoritative unit/line prices, `isOrderable`, `unavailableReason`, `fulfillmentType`, `isPolicyConfigured`, `isPreliminaryEstimate`, and breakdown from Pricing; queries Menu strictly for display fields |
| **Access Control** | Roles, permissions, authorization evaluation | Exports `ACCESS_CONTROL_AUTHORIZATION` consumed by `PricingPolicyAuthorizationAdapter` using dedicated Pricing permissions |
| **Order (Not Implemented)** | Order lifecycle and records | Will consume `PRICING_QUOTE_SERVICE.issueOrderQuote` at checkout with explicit fulfillment and require a configured branch policy |
| **Promotion (Future)** | Campaigns, coupons, discount eligibility and stacking | Separate future Bounded Context; not implemented in V1 |

Dependency direction is strictly acyclic: `Cart -> Pricing -> Menu` and `Pricing -> AccessControl`. `Menu` has **zero** runtime dependencies on `Pricing`. Pricing Domain (`src/contexts/pricing/domain`) has zero framework, Prisma, HTTP, Redis, or BullMQ dependencies.

---

## 4. Domain Model, Aggregates, Entities, and Value Objects

### Aggregates and Entities
- **`BranchPricingPolicy`** (`src/contexts/pricing/domain/entities/branch-pricing-policy.entity.ts`):
  - Aggregate Root scoped to `(organizationId, branchId)` (`branchId` unique).
  - Holds `taxRate: TaxRate`, `taxCalculationBasis: TaxCalculationBasis`, `roundingMode: RoundingMode`, `chargeRules: readonly BranchChargeRule[]`, optimistic `version`, and timestamps.
  - Provides `BranchPricingPolicy.defaultForBranch(...)` returning a transient zero-tax, zero-charge baseline used **only** for preliminary `CALCULATED` previews and Cart display when no policy has been configured (`isConfigured: false`).
  - Evaluates applicable charges via `resolveApplicableCharges(...)`: filters enabled configured rules matching `fulfillmentType` and rejects any internal `explicitCharges` whose `code` collides with or attempts to override any configured `BranchChargeRule` (`PRICING.CHARGE_OVERRIDE_FORBIDDEN`).
- **`PriceQuote`** (`src/contexts/pricing/domain/entities/price-quote.entity.ts`):
  - Immutable Aggregate Root representing a calculated or issued quote snapshot.
  - Holds `id`, `organizationId`, `branchId`, `isPolicyConfigured`, `purpose` (`CART_PREVIEW | ORDER_CHECKOUT | MANUAL_QUOTE`), `fulfillmentType` (`UNSPECIFIED | DELIVERY | PICKUP | DINE_IN`), `requestedByUserId`, `cartId`, `lines`, `breakdown`, `status` (`CALCULATED | ISSUED`), and `createdAt`.
  - Enforces line uniqueness, orderable count consistency, subtotal equality invariant, `ORDER_CHECKOUT` non-empty orderable items invariant, and `ISSUED => isPolicyConfigured === true` (`PRICING.POLICY_NOT_CONFIGURED`).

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
- **`PricingCalculationDomainService`** (`pricing-calculation.domain-service.ts`): Pure stateless Domain service orchestrating the complete calculation flow, including:
  - Enforcing `ISSUED` quotes require `branchPolicy !== null` (`isPolicyConfigured: true`).
  - Verifying resolved `offering.branchMenuItemId === lineInput.branchMenuItemId` (`PricingOfferingMismatchError`) in both strict and preview modes.
  - Verifying single-branch and single-organization consistency (`PricingBranchMismatchError`, `InvalidPricingDataError`).
  - Deriving all tax settings exclusively from `BranchPricingPolicy` (no caller tax override).

---

## 5. Pricing Calculation Flow

1. **Input & Policy Precondition Validation**: Validates `fulfillmentType`, ensures `ISSUED` quotes have a configured `branchPolicy`, rejects duplicate `branchMenuItemId`s, and validates `PricingQuantity`.
2. **Offering Resolution & Identity Verification**:
   - In `CART_PREVIEW` / preview (`allowNonOrderableItems: true`): missing offerings become unresolved lines (`lineTotal = null`, `includedInSubtotal = false`); existing offerings verify `offering.branchMenuItemId === requestedId`, branch/org match, and retain resolved unit/line prices even when `isOrderable = false` (`includedInSubtotal = false`).
   - In strict mode (`allowNonOrderableItems: false`, e.g., `ORDER_CHECKOUT`): missing or non-orderable offerings throw `PricingOfferingNotFoundError` or `PricingOfferingNotOrderableError`.
3. **Effective Unit Price & Line Total**: `EffectivePriceResolutionPolicy.resolve` -> `effectivePrice.toMoney().multiplyByInteger(quantity)`.
4. **Subtotal Aggregation**: Sums `lineTotal` for lines with `includedInSubtotal === true`.
5. **Additional Charges**: Evaluates enabled `BranchChargeRule`s matching `fulfillmentType` when `orderableItemsCount > 0`. Internal `explicitCharges` (allowed only on internal `PRICING_QUOTE_SERVICE.issueOrderQuote`, never HTTP) are validated and forbidden from colliding with configured rule codes.
6. **Taxable Base & Tax Calculation**:
   - `ITEMS_SUBTOTAL`: `taxableAmount = itemsSubtotal`
   - `SUBTOTAL_AND_TAXABLE_CHARGES`: `taxableAmount = itemsSubtotal + sum(taxable charges)`
   - Computes `taxAmount` via `TaxRate.calculateTaxAmount(taxableAmount, roundingMode)` using `BranchPricingPolicy`'s configured rate, basis, and rounding mode.
7. **Final Total & Quote**: `finalTotal = itemsSubtotal + chargesTotal + taxAmount`, assembled into `PriceBreakdown` and `PriceQuote` with explicit `isPolicyConfigured`.

---

## 6. Application Use Cases, CQRS, Ports, and Adapters

### Commands and Handlers
- `UpsertBranchPricingPolicyCommand` / `UpsertBranchPricingPolicyHandler`: Authorizes actor via `PRICING_POLICY_AUTHORIZATION_PORT`, verifies branch ownership via `PRICING_MENU_READ_PORT`, creates or updates `BranchPricingPolicy` with optimistic locking, and logs via `LOGGER_PORT`.
- `IssuePriceQuoteCommand` / `IssuePriceQuoteHandler`: Delegates to `PricingQuoteApplicationService.issueQuote`, requiring an existing configured `BranchPricingPolicy` (`BranchPricingPolicyNotConfiguredError`), recalculating fresh Menu prices, and persisting an `ISSUED` `PriceQuote` snapshot. HTTP callers cannot supply tax overrides or explicit charges.

### Queries and Handlers
- `GetBranchPricingPolicyQuery` / `GetBranchPricingPolicyHandler`: Authorizes via `canReadBranchPricingPolicy` and returns persisted policy (`isConfigured: true`) or transient zero-tax/zero-charge baseline (`isConfigured: false`).
- `PreviewPriceQuoteQuery` / `PreviewPriceQuoteHandler`: Executes stateless `CALCULATED` preview via `PricingQuoteApplicationService.previewQuote` (rejecting `ORDER_CHECKOUT` purpose and exposing `isPolicyConfigured`).
- `GetPriceQuoteByIdQuery` / `GetPriceQuoteByIdHandler`: Loads persisted `PriceQuote` and authorizes either the requesting owner (`requestedByUserId`) or an actor with branch pricing read permission.

### Ports and Adapters
- `PRICING_MENU_READ_PORT` -> `MenuContextPricingMenuReadAdapter` (adapts Menu's `PUBLIC_BRANCH_MENU_ITEM_LOOKUP`, forwarding canonical `isOrderable`, `unavailableReason`, `basePriceInToman`, `priceOverrideInToman`).
- `BRANCH_PRICING_POLICY_REPOSITORY_PORT` -> `PrismaBranchPricingPolicyRepository`
- `PRICE_QUOTE_REPOSITORY_PORT` -> `PrismaPriceQuoteRepository`
- `PRICING_POLICY_AUTHORIZATION_PORT` -> `PricingPolicyAuthorizationAdapter` (uses `ACCESS_CONTROL_AUTHORIZATION` with dedicated Pricing permissions).
- Public contract: `PRICING_QUOTE_SERVICE` -> `PricingQuoteApplicationService`.

---

## 7. Persistence Models (`prisma/models/pricing.prisma`)

Migrations:
- `prisma/migrations/20261216160702_add_pricing_context/migration.sql`
- `prisma/migrations/20261216171648_add_price_quote_policy_configured_flag/migration.sql`

Models:
- **`BranchPricingPolicy`**: `id`, `organizationId`, `branchId` (unique), `currency`, `taxRateBps`, `taxCalculationBasis`, `roundingMode`, `version`, `createdAt`, `updatedAt`.
- **`BranchPricingChargeRule`**: child of `BranchPricingPolicy` (`onDelete: Cascade`), `@@unique([policyId, code])`, `amountInToman BigInt`, `type`, `applicability`, `taxable`, `isEnabled`.
- **`PriceQuote`**: immutable snapshot header (`id`, `organizationId`, `branchId`, `isPolicyConfigured`, `purpose`, `fulfillmentType`, `requestedByUserId`, `cartId`, `status`, `currency`, `itemsSubtotalInToman BigInt`, `chargesTotalInToman BigInt`, `taxRateBps`, `taxCalculationBasis`, `roundingMode`, `taxableAmountInToman BigInt`, `taxAmountInToman BigInt`, `finalTotalInToman BigInt`, counts, `createdAt`).
- **`PriceQuoteLine`**: child of `PriceQuote` (`onDelete: Cascade`), `@@unique([quoteId, branchMenuItemId])`, `lineOrder`, nullable `BigInt` unit/override/effective/line prices when unresolved.
- **`PriceQuoteCharge`**: child of `PriceQuote` (`onDelete: Cascade`), `@@unique([quoteId, code])`, `chargeOrder`, `amountInToman BigInt`.

PostgreSQL `CHECK` constraints enforce non-negative amounts, `taxRateBps BETWEEN 0 AND 10000`, positive `version` and `quantity`, and `finalTotalInToman = itemsSubtotalInToman + chargesTotalInToman + taxAmountInToman`.

---

## 8. Cross-Context Integration

- **Menu**:
  - `PublicBranchMenuItemLookup` defines the canonical `resolvePublicBranchMenuItemUnavailableReason` precedence and exposes `isOrderable` and `unavailableReason` on `PublicBranchMenuItemLookupItem` alongside `basePriceInToman` and `priceOverrideInToman`.
  - Menu's internal read mappers (`PrismaBranchMenuItemReadMapper`, `PrismaPublicMenuReadMapper`, `PrismaPublicBranchMenuItemLookupRepository`) consistently enforce positive safe-integer validation (`> 0 && Number.isSafeInteger`).
- **Cart**:
  - `CartMenuOffering` and `MenuContextCartMenuReadAdapter` carry display metadata (`nameFa`, `nameEn`, `imageId`) and Menu's orderability result for write guards (`assertOfferingCanBeOrdered`), with zero pricing data.
  - `CartReadModelAssembler.assemble` delegates **all** monetary calculations, `isOrderable`, `unavailableReason`, `unavailableItemsCount`, and line/subtotal totals to `CART_PRICING_PORT` (`PricingContextCartPricingAdapter` -> `PRICING_QUOTE_SERVICE.calculateCartQuote`), ensuring Cart pricing and item orderability cannot contradict each other even under concurrent Menu updates (`branch.isActive` also reconciles against Pricing's `ORGANIZATION_INACTIVE` / `BRANCH_INACTIVE` reasons).
  - `CartReadModel.pricing` (`CartPricingSummaryResponseDto`) explicitly surfaces `fulfillmentType` (`UNSPECIFIED`), `isPolicyConfigured`, and `isPreliminaryEstimate`.
- **Order (Planned)**: When the Order Bounded Context is introduced, Order checkout will supply concrete fulfillment (`DELIVERY | PICKUP | DINE_IN`) to `PRICING_QUOTE_SERVICE.issueOrderQuote(...)`, which requires a configured `BranchPricingPolicy`, recalculates against current Menu data, and persists an immutable `ISSUED` `PriceQuote` snapshot.

---

## 9. HTTP Endpoints, Authorization, Configuration, and Errors

### Endpoints & Authorization
- `GET /organizations/:organizationId/branches/:branchId/pricing-policy` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — requires `organization.pricing.policy.read` OR (`branch.pricing.policy.read` on target branch). Granted to `ORGANIZATION_OWNER` and `BRANCH_MANAGER` system roles; NOT granted by generic `organization.branches.read` or `branch.dashboard.read`.
- `PUT /organizations/:organizationId/branches/:branchId/pricing-policy` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — requires `organization.pricing.policy.manage` (delegable by organization owner to dedicated custom Finance/Pricing roles) OR (`branch.pricing.policy.manage` [non-delegable] on target branch). Neither `organization.branches.update`, `branch.profile.update`, nor `BRANCH_MANAGER` grants write access.
- `POST /pricing/quotes/preview` (`@Auth(AuthType.None)`) — stateless preview calculation (`CART_PREVIEW | MANUAL_QUOTE` only; no tax/charge override fields allowed; rejects unwhitelisted fields with `400`).
- `POST /pricing/quotes` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — recalculates against Menu + persisted `BranchPricingPolicy` and persists an `ISSUED` quote snapshot (`422 PRICING.POLICY_NOT_CONFIGURED` if branch policy is unconfigured; `400` if caller attempts to send `taxOverride` or `explicitCharges`).
- `GET /pricing/quotes/:quoteId` (`@Auth(AuthType.Bearer, AuthType.Cookie)`) — requesting owner (`requestedByUserId`) or branch pricing policy reader retrieval.

### Configuration
Pricing V1 requires **no** additional environment variables in `src/config/env.schema.ts`; tax rates, calculation basis, rounding modes, and charges are persisted per branch in `BranchPricingPolicy`.

### Error Handling
- Domain errors extend `DomainError` (`PRICING.*` error codes) and map via `GlobalHttpExceptionFilter` + `http-error-mapper.ts`:
  - `InvalidPricingDataError` (`422` `BUSINESS_RULE` for validation/invariant failures including `PRICING.POLICY_NOT_CONFIGURED` and `PRICING.CHARGE_OVERRIDE_FORBIDDEN`)
  - `PricingOfferingNotOrderableError` (`422` `BUSINESS_RULE`)
  - `PricingOfferingNotFoundError` (`404` `NOT_FOUND`)
  - `PricingBranchMismatchError`, `PricingOfferingMismatchError` (`409` `CONFLICT`)
- Application errors extend `ApplicationError`:
  - `PricingBranchNotFoundError` (`404`)
  - `BranchPricingPolicyNotFoundError` (`404`)
  - `BranchPricingPolicyNotConfiguredError` (`422` `BUSINESS_RULE`, `PRICING.POLICY_NOT_CONFIGURED`)
  - `PriceQuoteNotFoundError` (`404`)
  - `BranchPricingPolicyConcurrencyConflictError` (`409`)
  - `PricingForbiddenError` (`403`)
