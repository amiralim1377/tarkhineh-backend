# Promotion Bounded Context — Architectural Decisions & Open Questions

## 1. Boundary & Dependency Decisions

### AD-01: Pricing Remains the Sole Owner of Monetary Math
- **Decision**: Promotion evaluates eligibility, priority, and stacking compatibility and emits `PromotionDiscountInstruction` objects (rules, targets, basis, percentage bps / fixed Toman amount, caps). Pricing computes actual line/order discounts, rounding, proportional allocations, discounted subtotals, tax, and `PriceQuote` persistence.
- **Alternative Considered**: Having Promotion compute discount Toman totals directly and pass flat numbers to Pricing (as hypothesized in early Pricing V1 notes).
- **Rationale**: Prevents dual monetary engines, guarantees single-source `RoundingPolicy` & `BigInt` overflow protection, ensures order-level allocations and line remaining balances stay consistent with `BranchPricingPolicy`, and keeps client tampering impossible.

### AD-02: Acyclic Cross-Context Read Contracts
- **Decision**: Add `ORGANIZATION_BRANCH_LOOKUP` in `OrganizationManagementModule` and `PROMOTION_MENU_TARGET_LOOKUP` in `MenuModule`. `PromotionModule` depends on `{OrganizationManagementModule, MenuModule, AccessControlModule}`; `PricingModule` depends on `{MenuModule, PromotionModule, AccessControlModule}`.
- **Rationale**: Avoids direct Prisma cross-context repository coupling while keeping `Menu`, `OrganizationManagement`, and `AccessControl` 100% independent of `Promotion` and `Pricing`.

---

## 2. Campaign, Promotion, and Coupon Modeling Decisions

### AD-03: Separate Aggregates for Campaign, Promotion, Coupon, and CouponUsage
- **Decision**: `Campaign`, `Promotion`, `Coupon`, and `CouponUsage` are separate Aggregates.
- **Rationale**:
  - Standalone Promotions do not require a Campaign (`campaignId = null`).
  - Campaigns do not hold unbounded Promotion collections.
  - Coupons can exist in multiples per Promotion and undergo high-concurrency row-level locking (`SELECT ... FOR UPDATE` on `Coupon` + `CouponUsage` records) without locking Campaign or Promotion catalog edits unnecessarily (except when Promotion itself defines `maxTotalApplications`).

### AD-04: Campaign-Promotion Ownership & Scope Compatibility
- **Decision**:
  - `BRANCH`-owned Campaigns (`ownerBranchId = B`) can only contain `BRANCH`-owned Promotions of the same branch `B` (`scope = SELECTED_BRANCHES([B])`).
  - `ORGANIZATION`-owned Campaigns (`ownerBranchId = null`) can contain `ORGANIZATION`-owned Promotions whose `ExecutionScope` is a subset of the Campaign's scope (`ALL_ORGANIZATION_BRANCHES ⊇ SELECTED_BRANCHES`) and whose `[startsAt, endsAt)` window is contained within the Campaign's `[startsAt, endsAt)`.
  - Updates to a Campaign that narrow its scope or validity window validate all attached non-archived (`DRAFT | ENABLED | PAUSED`) Promotions and reject narrowing that would violate an attached Promotion's boundary.
- **Rationale**: Enforces consistent administrative ownership boundaries (branch managers cannot alter org-owned promotions, and org campaign updates cannot silently orphan active promotion schedules/branches).

### AD-05: Dual-Channel Activation (`AUTOMATIC`, `COUPON`, `AUTOMATIC_AND_COUPON`) & Deduplication
- **Decision**: `Promotion.activationMode` supports `AUTOMATIC`, `COUPON`, and `AUTOMATIC_AND_COUPON`. Coupons can only be attached when `activationMode !== AUTOMATIC`. During evaluation, candidate promotions are deduplicated by `promotionId`:
  - If an `AUTOMATIC_AND_COUPON` promotion already qualifies via `AUTOMATIC`, it is applied once as `AUTOMATIC` without consuming the customer's submitted Coupon usage quota (unless `AUTOMATIC` path was ineligible — Wait: since eligibility rules live on the Promotion, `AUTOMATIC` qualifies whenever the Promotion qualifies; if a customer submits a valid coupon matching a promotion already triggered automatically, deduplication yields ONE application and preserves the coupon's remaining uses, while still validating the submitted coupon for rejection feedback if invalid/expired/exhausted!).
- **Rationale**: Prevents double discounting and prevents burning a limited-use coupon for a promotion the user already earned automatically.

### AD-06: Coupon Code Normalization and Tenant-Scoped Uniqueness
- **Decision**:
  - Coupon codes are normalized via `trim().toUpperCase()` and must match `^[A-Z0-9_-]{3,32}$`.
  - Uniqueness is scoped per Organization and branch boundary:
    - An organization-wide coupon (`branchId IS NULL`) is unique per `(organizationId, code)` and cannot coexist with a branch-specific coupon of the same code in that Organization.
    - A branch-specific coupon (`branchId IS NOT NULL`) is unique per `(organizationId, branchId, code)` and cannot collide with an organization-wide coupon of the same code in that Organization.
    - Enforced via PostgreSQL partial unique indexes plus transactional cross-scope collision checks.
- **Rationale**: Multi-tenant organizations can independently use common codes like `WELCOME10`, different branches in the same organization can run independent local codes without leaking existence across branches, and no ambiguous dual match can ever occur within a single branch checkout.

---

## 3. Target, Effect, and Calculation Semantics (V1 Decisions & Provisional Business Assumptions)

### AD-07: Menu Target Resolution Across Organizations and Branches
- **Decision**:
  - `PRODUCT` targets support typed references: `MENU_ITEM` (organization-wide or owner-branch product concept) and `BRANCH_MENU_ITEM` (branch-specific sellable offering).
  - `CATEGORY` targets support typed references: `MENU_CATEGORY` (stable cross-branch category concept) and `BRANCH_MENU_CATEGORY` (branch-specific category assignment).
  - `BRANCH_MENU_ITEM` and `BRANCH_MENU_CATEGORY` references are forbidden under `ALL_ORGANIZATION_BRANCHES` scope and must belong to a branch inside `selectedBranchIds`.
  - For `CATEGORY` evaluation, a `BranchMenuItem` matches a targeted category when assigned via `BranchMenuItemCategory` to an **active** `MenuCategory` (`status === 'ACTIVE'`) whose `BranchMenuCategory` is **visible** (`isVisible === true`).
- **Assumption / Business Note**: Requiring `MenuCategory.status === 'ACTIVE' && BranchMenuCategory.isVisible === true` aligns category promotion eligibility with Tarkhineh's `PrismaPublicMenuReadRepository` visibility semantics.

### AD-08: Fixed-Amount Application Basis (Explicit Provisional Business Decision)
- **Decision**: `FIXED_AMOUNT` discount effects require an explicit `applicationBasis: FixedDiscountApplicationBasis`:
  - `PER_ELIGIBLE_UNIT`: Multiplies `amountInToman` by eligible line `quantity`, capped at each eligible line's remaining total (V1 default for `PRODUCT` and `CATEGORY` targets).
  - `ONCE_PER_ELIGIBLE_LINE`: Applies `amountInToman` once per matching orderable line regardless of quantity, capped at each line's remaining total (valid for `PRODUCT` and `CATEGORY` targets).
  - `ONCE_PER_ORDER`: Applies `amountInToman` once across the qualifying scope/order, capped at the eligible monetary base (required for `ORDER` target; also permitted for `PRODUCT`/`CATEGORY` to express "X Toman off qualifying items once per order").
- **Rationale**: Resolves the ambiguity highlighted in Prompt Section 9.5 explicitly in Domain, Persistence, Contracts, and API DTOs instead of overloading a single opaque field.

### AD-09: Stacking, Priority, Tie-Breaking, and Discount Caps
- **Decision**:
  - Higher integer `priority` executes first (`priority` in `0..100000`, default `0`).
  - Deterministic tie-breaking order when priorities are equal:
    1. `priority DESC`
    2. Target specificity: `PRODUCT > CATEGORY > ORDER`
    3. Scope specificity: `BRANCH-owned > SELECTED_BRANCHES > ALL_ORGANIZATION_BRANCHES`
    4. `createdAt ASC`
    5. `promotionId ASC`
  - Combinability modes: `COMBINABLE`, `EXCLUSIVE`, `EXCLUSIVE_IN_GROUP` (with required normalized `exclusivityGroup`).
  - **Compounding / Remaining-Balance Application in Pricing**:
    - Line-level discounts (`PRODUCT`, `CATEGORY`) execute sequentially against each eligible line's remaining balance (`lineTotal - discountsSoFar`), preventing negative line totals even when multiple combinable discounts stack.
    - Promotion-level `maxDiscountAmountInToman` caps total discount across all qualifying lines for that promotion via exact `BigInt` largest-remainder proportional allocation (`lineOrder ASC` tie-breaker).
    - Order-level discounts (`ORDER`) execute after line-level discounts against `itemsSubtotal - lineDiscountsTotal` and are allocated proportionally across orderable lines with positive remaining balance (`BigInt` largest-remainder, `lineOrder ASC`).
- **Assumption / Business Note**: Priority-driven conflict resolution is intentionally preferred over "maximum customer discount" optimization so business managers retain predictable control over exclusive campaigns.

### AD-10: Minimum Spend & Minimum Quantity Eligibility Basis
- **Decision**:
  - `minOrderSubtotalInToman` is evaluated against the **pre-discount orderable `itemsSubtotalInToman`** (independent of promotion stacking order so eligibility does not oscillate circularly).
  - `minEligibleQuantity` is evaluated against the sum of quantities of orderable lines matching the promotion's `DiscountTarget` (`PRODUCT`/`CATEGORY` matching lines, or all orderable lines for `ORDER`).
  - `allowedFulfillmentTypes`: when configured (e.g., `['DELIVERY']`), requires the quote's `fulfillmentType` to match one of the allowed concrete values; `FULFILLMENT_TYPE.UNSPECIFIED` (such as Cart browsing before checkout) does **not** satisfy a fulfillment-restricted promotion.

### AD-11: Tax Interaction Basis (Explicit V1 Assumption)
- **Decision**: Promotional discounts reduce the net item subtotal prior to tax calculation:
  - `discountedItemsSubtotal = itemsSubtotal - discountsTotal` (`>= 0`)
  - `ITEMS_SUBTOTAL`: `taxableAmount = discountedItemsSubtotal`
  - `SUBTOTAL_AND_TAXABLE_CHARGES`: `taxableAmount = discountedItemsSubtotal + taxableChargesTotal`
  - `finalTotal = discountedItemsSubtotal + chargesTotal + taxAmount`
- **Rationale**: Standard commercial VAT/tax treatment where customer discounts reduce taxable goods revenue. If a future jurisdiction requires pre-discount tax calculation on manufacturer coupons, a `TaxDiscountBasis` enum (`POST_DISCOUNT` | `PRE_DISCOUNT`) can be added to `BranchPricingPolicy`.

### AD-12: Schedule Semantics & Timezones
- **Decision**: All Campaign, Promotion, and Coupon timestamps are stored and evaluated as UTC instants over half-open intervals `[startsAt, endsAt)` (`now >= startsAt && now < endsAt`). Time-derived statuses (`NOT_STARTED | ACTIVE | EXPIRED`) are computed at evaluation/read time from `Clock.now()`, without background jobs.
- **Note on Timezones**: `Branch.timeZoneId` exists in Organization Management; V1 uses absolute UTC timestamps for deterministic cross-branch scheduling, leaving branch-local recurring business-hour promotions (e.g., "Fridays 12:00-15:00 in branch timezone") as a V2 extension.

### AD-13: Guest Customer Usage Restrictions
- **Decision**: Public/unauthenticated preview requests never accept client-supplied customer IDs for usage-limit evaluation. `customerId` comes solely from verified authentication (`AuthenticatedPrincipal.userId`). Any Promotion or Coupon with `maxUsesPerCustomer !== null` (or `maxApplicationsPerCustomer !== null`) is rejected for guest/unauthenticated requests (`CUSTOMER_AUTHENTICATION_REQUIRED`). Total usage caps (`maxTotalUses`, `maxTotalApplications`) remain enforced for both customers and guests.

### AD-14: Concurrency-Safe Coupon Reservation & Redemption Lifecycle
- **Decision**: `CouponUsage` implements `RESERVED -> REDEEMED` or `RESERVED -> RELEASED / EXPIRED` with mandatory caller-supplied `reservationKey` idempotency.
  - Reservation runs inside a database transaction that locks the parent `Promotion` (if usage-limited) and `Coupon` row (`SELECT ... FOR UPDATE`), expires stale `RESERVED` rows where `expiresAt <= now` in-place before capacity evaluation, enforces total and per-customer limits, and is additionally guarded by PostgreSQL `CHECK` constraints (`"reservedCount" >= 0 AND "redeemedCount" >= 0 AND ("maxTotalUses" IS NULL OR ("reservedCount" + "redeemedCount") <= "maxTotalUses")`).
  - Cart and Preview flows (`POST /promotions/evaluate`, `POST /pricing/quotes/preview`, `POST /pricing/quotes`) NEVER create `CouponUsage` reservations. Reservations are exposed strictly via the internal `PROMOTION_COUPON_USAGE_SERVICE` application contract for trusted Order checkout orchestration.

### AD-15: Pre-Existing Access Control Baseline Specs
- **Observation**: Existing baseline tests (`src/contexts/access-control/domain/permissions/permission-catalog.unit.spec.ts`, `prisma/seed/access-control-seed.unit.spec.ts`, `test/integration/access-control/seed/permission-registry-seed.integration.spec.ts`) assert historical counts (`30`, `26`, `8`) from before Menu and Pricing were added and are already failing on unmodified `campaign` branch.
- **Decision**: Register the 12 new Promotion/Campaign/Coupon permissions in `permission-catalog.ts` and `prisma/seed/access-control-seed.ts` without modifying unrelated historical baseline test files.

---

## 4. Future Roadmap & Extension Points

1. **Future Discount Targets & Effects**: `SHIPPING` (free/discounted delivery charges), `FREE_PRODUCT`, `BUY_X_GET_Y`, `BUNDLE`, `TIERED_DISCOUNT`, `FIXED_PRICE`.
2. **Recurring Branch-Local Schedules**: Happy hours / weekday windows evaluated against `Branch.timeZoneId`.
3. **Order & Payment Integration**: Order checkout calling `PRICING_QUOTE_SERVICE.issueOrderQuote` + `PROMOTION_COUPON_USAGE_SERVICE.reserveCouponUsages` -> Payment confirmation calling `confirmCouponRedemptions` or cancellation/timeout calling `releaseCouponReservations`.
4. **Customer Segments, Loyalty, & Referral Codes**: Authenticated customer segment matching in `PromotionEligibilityRules`.
5. **Promotion Budget Caps & Marketing Analytics**: Total Toman spend caps per campaign/promotion and read-optimized reporting projections fed by Promotion domain events.
