# Pricing Context — Architectural Decisions, Missing Business Decisions & Roadmap

## 1. Monetary Representation & Precision Decisions

- **Currency**: `TOMAN` (integer minor unit = 1 Toman, 0 decimal places), matching existing `MenuItem.basePrice`, `BranchMenuItem.priceOverride`, and `CartReadModel.*InToman`.
- **Persistence**: `BigInt` columns in PostgreSQL (`prisma/models/pricing.prisma`), validated against `Number.isSafeInteger` (and `> 0` for unit/menu prices) at persistence mapper boundaries.
- **Arithmetic**: All intermediate percentage/tax calculations (`TaxRate.calculateTaxAmount`) and integer rounding (`RoundingPolicy.roundNonNegativeDivision`) use `BigInt` arithmetic to prevent IEEE-754 floating-point drift, with explicit `PricingCalculationOverflowError` guards at `Number.MAX_SAFE_INTEGER`.
- **Tax Rate Representation**: Basis points (`0..10000`, integer) instead of floating-point decimals.

---

## 2. Explicit Policy & Integrity Decisions

Because Tarkhineh does not define statutory global tax rates or universal delivery fees in code, Pricing V1 combines **explicit configuration** with **safe financial defaults**:

1. **Unconfigured vs. Explicitly Configured Zero Policy**:
   - **Authoritative issuance (`POST /pricing/quotes` and `PRICING_QUOTE_SERVICE.issueOrderQuote`)** refuses unconfigured branches (`422 PRICING.POLICY_NOT_CONFIGURED`). A branch must explicitly persist a `BranchPricingPolicy` (even when tax is deliberately `0` bps with `[]` charges -> `isPolicyConfigured: true`) before issuing authoritative financial snapshots.
   - **Preliminary presentation (`POST /pricing/quotes/preview` and `CartReadModel`)** falls back to `BranchPricingPolicy.defaultForBranch(...)` (`0` bps tax, `[]` charges) with `isPolicyConfigured: false` so cart browsing remains non-breaking without fabricating tax or fees.
2. **Zero Caller-Supplied Financial Overrides**:
   - Public HTTP endpoints accept neither `taxOverride` nor `explicitCharges` (`forbidNonWhitelisted: true` returns `400 Bad Request`).
   - `PricingCalculationDomainService` derives tax settings strictly from `BranchPricingPolicy`.
   - Internal `PRICING_QUOTE_SERVICE.issueOrderQuote` accepts non-conflicting internal `explicitCharges`, while `BranchPricingPolicy.resolveApplicableCharges` rejects any code colliding with a configured `BranchChargeRule` (`PRICING.CHARGE_OVERRIDE_FORBIDDEN`).
3. **Tax Calculation Order / Basis**: `TaxCalculationBasis` (`ITEMS_SUBTOTAL` vs. `SUBTOTAL_AND_TAXABLE_CHARGES`) and per-charge `taxable` flags are configured explicitly per branch on `BranchPricingPolicy`.
4. **Additional Charge Applicability**: Each `BranchChargeRule` declares `applicability` (`ALWAYS | DELIVERY_ONLY | PICKUP_ONLY | DINE_IN_ONLY | EXPLICIT_ONLY`) and `isEnabled`.
5. **Rounding Tie-Breaking**: `RoundingPolicy` supports `HALF_UP`, `HALF_EVEN`, `FLOOR`, and `CEIL`, configured explicitly on `BranchPricingPolicy` and captured on each `PriceQuote`.
6. **Zero-Orderable-Items Carts**: Configured branch charges do not apply when a cart has zero orderable items (`orderableItemsCount === 0`), keeping empty or unavailable-only carts at `0` total.
7. **Granular Authorization Boundaries**: Pricing Policy read/manage access uses dedicated `organization.pricing.policy.*` and `branch.pricing.policy.*` permissions rather than reusing broad `organization.branches.update` or `branch.profile.update`. `organization.pricing.policy.manage` is explicitly delegable to dedicated custom finance/pricing roles created by an organization owner, while `BRANCH_MANAGER` receives read-only `branch.pricing.policy.read`.

---

## 3. Known Limitations & Intentional Trade-offs (V1)

1. **Menu Display Price Projection**: `Menu`'s read mappers (`PrismaBranchMenuItemReadMapper`, `PrismaPublicMenuReadMapper`, `BranchMenuItem.getEffectivePrice`) resolve display `priceOverride ?? basePrice` locally for Menu's own endpoints so `MenuModule` does not depend on `PricingModule` (avoiding circular dependencies). Validation invariants (`> 0 && Number.isSafeInteger`) match `Pricing`'s `UnitPrice` across all Menu mappers.
2. **Parallel Display Read in `CartReadModelAssembler`**: When assembling non-empty carts, `CartReadModelAssembler` runs a Menu display read (`nameFa`, `nameEn`, `imageId`, branch summary) in parallel with `CART_PRICING_PORT.calculateCartPricing` (which reads Menu offerings + policy authoritatively for Pricing). Pricing display names do not belong in Pricing Domain, and unverified prices do not enter Pricing from Cart. All financial amounts, `isOrderable`, `unavailableReason`, `unavailableItemsCount`, and branch-inactive reconciliation come strictly from Pricing so displayed totals and orderability cannot contradict each other.
3. **Cart Fulfillment Type (`UNSPECIFIED`)**: `Cart` does not yet store a user-selected `fulfillmentType`, so Cart calls `calculateCartQuote` with `FULFILLMENT_TYPE.UNSPECIFIED` (`ALWAYS` charges apply; `DELIVERY_ONLY` / `PICKUP_ONLY` / `DINE_IN_ONLY` charges are excluded). `CartPricingSummaryResponseDto` exposes `fulfillmentType`, `isPolicyConfigured`, and `isPreliminaryEstimate: true` to signal this explicitly to clients until checkout.
4. **Single Currency**: Only `TOMAN` is supported in V1.
5. **Access Control Registry Count Specs**: Pre-existing Access Control baseline unit/integration tests (`permission-catalog.unit.spec.ts`, `access-control-seed.unit.spec.ts`, `permission-registry-seed.integration.spec.ts`) assert historical pre-Menu counts (`30`, `26`, `8`) and were left untouched outside Pricing scope (`74` total registry permissions, `49` for `ORGANIZATION_OWNER`, `30` for `BRANCH_MANAGER` are synchronized in `prisma/seed/access-control-seed.ts`).

---

## 4. Future Promotion Bounded Context Integration Strategy

When the independent **Promotion** Bounded Context is introduced (supporting percentage/fixed discounts, product/category/branch/org discounts, coupons, time-based rules, customer eligibility, minimum spend, usage limits, stacking, priority, and caps):

- **Ownership Boundary**: Promotion owns campaigns, coupons, eligibility evaluation, stacking, and discount calculation rules. Pricing owns base/branch resolution, line totals, tax, additional charges, rounding, and final quote assembly.
- **Integration Seam**: Pricing will accept an optional validated `DiscountAllocation` / `AppliedPromotionAdjustment` contract output from Promotion and insert a `discountsTotal` / `adjustments` stage between `itemsSubtotal` and `taxableAmount` / `finalTotal` inside `PricingCalculationDomainService` and `PriceBreakdown`.
- No discount engine, coupon parser, or campaign abstraction was added prematurely in V1.

---

## 5. Advanced Pricing Roadmap (Not Implemented in V1)

1. **Combo & Bundle Pricing**: Component-aware bundle items and bundle override resolution.
2. **Time-Based Pricing**: Happy-hour or schedule-driven price modifiers evaluated via `Clock`.
3. **Order Creation Recalculation**: Order Context calling `PRICING_QUOTE_SERVICE.issueOrderQuote` at order placement with explicit fulfillment and configured policy enforcement.
4. **Quote Expiration**: Adding `expiresAt` / `EXPIRED` status on `PriceQuote` and rejecting expired quotes at order submission.
5. **Pricing Audit Trail**: Persistent audit log of `BranchPricingPolicy` changes and quote calculation inputs.
