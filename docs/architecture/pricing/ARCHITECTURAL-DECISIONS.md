# Pricing Context — Architectural Decisions, Missing Business Decisions & Roadmap

## 1. Monetary Representation & Precision Decisions

- **Currency**: `TOMAN` (integer minor unit = 1 Toman, 0 decimal places), matching existing `MenuItem.basePrice`, `BranchMenuItem.priceOverride`, and `CartReadModel.*InToman`.
- **Persistence**: `BigInt` columns in PostgreSQL (`prisma/models/pricing.prisma`), validated against `Number.isSafeInteger` at persistence mapper boundaries.
- **Arithmetic**: All intermediate percentage/tax calculations (`TaxRate.calculateTaxAmount`) and integer rounding (`RoundingPolicy.roundNonNegativeDivision`) use `BigInt` arithmetic to prevent IEEE-754 floating-point drift, with explicit `PricingCalculationOverflowError` guards at `Number.MAX_SAFE_INTEGER`.
- **Tax Rate Representation**: Basis points (`0..10000`, integer) instead of floating-point decimals.

---

## 2. Unresolved Business Decisions (Documented, Not Invented)

Because the existing Tarkhineh codebase did not define statutory tax or charge policies, Pricing V1 intentionally avoids inventing hardcoded defaults and instead makes these policies **explicitly configurable**:

1. **Statutory / Default Tax Rate**: No tax rate (e.g., 9% or 10% VAT) is hardcoded. Unconfigured branches default to `0` bps (`0%`). Branch managers configure `taxRateBps` explicitly via `BranchPricingPolicy` or callers supply `taxOverride`.
2. **Tax Calculation Order / Basis**: Whether additional charges (packaging, delivery, service) are taxable is not globally hardcoded. `TaxCalculationBasis` (`ITEMS_SUBTOTAL` vs. `SUBTOTAL_AND_TAXABLE_CHARGES`) and per-charge `taxable` flags must be specified explicitly on `BranchPricingPolicy` / charge rules.
3. **Additional Charge Amounts & Eligibility**: Packaging, delivery, and service fees are not assumed to apply universally. Each `BranchChargeRule` declares `applicability` (`ALWAYS | DELIVERY_ONLY | PICKUP_ONLY | DINE_IN_ONLY | EXPLICIT_ONLY`) and `isEnabled`. When `fulfillmentType` is `UNSPECIFIED` (such as Cart browsing), `DELIVERY_ONLY` charges do not apply.
4. **Rounding Tie-Breaking**: Instead of hardcoding a single rounding tie-breaker across all branches, `RoundingPolicy` supports `HALF_UP`, `HALF_EVEN`, `FLOOR`, and `CEIL`, stored explicitly on `BranchPricingPolicy` and `PriceQuote`.
5. **Zero-Orderable-Items Carts**: Configured branch charges do not apply when a cart has zero orderable items (`orderableItemsCount === 0`), keeping empty or unavailable-only carts at `0` total.

---

## 3. Known Limitations (V1)

1. **Menu Read DTOs**: `Menu`'s internal read mappers (`PrismaBranchMenuItemReadMapper`, `PrismaPublicMenuReadMapper`, `BranchMenuItem.getEffectivePrice`) still compute `effectivePriceInToman` / `priceInToman` locally for Menu's own endpoints to avoid a circular dependency `MenuModule <-> PricingModule` and preserve existing Menu contracts. All Cart and Pricing calculations flow exclusively through Pricing.
2. **Single Currency**: Only `TOMAN` is supported in V1. Multi-currency conversion would require an explicit exchange-rate domain concept.
3. **Cart Fulfillment Type**: `Cart` does not yet store a selected `fulfillmentType`, so Cart pricing calls `calculateCartQuote` with `FULFILLMENT_TYPE.UNSPECIFIED` (applying `ALWAYS` charges such as packaging, while excluding `DELIVERY_ONLY` / `PICKUP_ONLY` charges until checkout/preview specifies fulfillment).
4. **Permissions Catalog**: Pricing reuses existing branch permissions (`organization.branches.read`, `branch.dashboard.read`, `organization.branches.update`, `branch.profile.update`) rather than mutating `permission-catalog.ts` (which has strict count assertions in `permission-catalog.unit.spec.ts`). Dedicated pricing permissions can be added later when Access Control permission registry is expanded.

---

## 4. Future Promotion Bounded Context Integration Strategy

When the independent **Promotion** Bounded Context is introduced (supporting percentage/fixed discounts, product/category/branch/org discounts, coupons, time-based rules, customer eligibility, minimum spend, usage limits, stacking, priority, and caps):

- **Ownership Boundary**: Promotion owns campaigns, coupons, eligibility evaluation, stacking, and discount calculation rules. Pricing owns base/branch resolution, line totals, tax, additional charges, rounding, and final quote assembly.
- **Integration Seam**: Pricing will accept an optional validated `DiscountAllocation` / `AppliedPromotionAdjustment` contract output from Promotion (evaluated prior to or alongside quote calculation) and insert a `discountsTotal` / `adjustments` stage between `itemsSubtotal` and `taxableAmount` / `finalTotal` inside `PricingCalculationDomainService` and `PriceBreakdown`.
- No discount engine, coupon parser, or campaign abstraction was added prematurely in V1.

---

## 5. Advanced Pricing Roadmap (Not Implemented in V1)

1. **Combo & Bundle Pricing**: Component-aware bundle items and bundle override resolution.
2. **Time-Based Pricing**: Happy-hour or schedule-driven price modifiers evaluated via `Clock`.
3. **Order Creation Recalculation**: Order Context calling `PRICING_QUOTE_SERVICE.issueOrderQuote` at order placement so Cart display prices are never blindly trusted.
4. **Quote Expiration**: Adding `expiresAt` / `EXPIRED` status on `PriceQuote` and rejecting expired quotes at order submission.
5. **Pricing Audit Trail**: Persistent audit log of `BranchPricingPolicy` changes and quote calculation inputs.
