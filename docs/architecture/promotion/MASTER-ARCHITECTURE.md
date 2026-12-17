# Promotion Bounded Context (V1) — Master Architecture

## 1. Context Overview and Core Responsibilities

The **Promotion** Bounded Context (`src/contexts/promotion`) is an independent, multi-tenant, multi-organization, and multi-branch marketing campaign, promotion rule, and coupon management context for **Tarkhineh**.

Promotion owns:
- **Campaign Management**: Marketing initiative grouping, campaign ownership, branch execution scope, campaign schedule (`[startsAt, endsAt)`), and campaign lifecycle (`DRAFT | ENABLED | PAUSED | ARCHIVED`).
- **Promotion Management**: Standalone and campaign-associated promotional rules, activation channels (`AUTOMATIC`, `COUPON`, `AUTOMATIC_AND_COUPON`), discount target definitions (`PRODUCT`, `CATEGORY`, `ORDER`), discount effect specifications (`PERCENTAGE`, `FIXED_AMOUNT`), eligibility conditions, usage limits, priority, and stacking policies.
- **Coupon Management**: Code normalization, multi-tenant scoped uniqueness, coupon validity windows, administrative status, usage limits (`maxTotalUses`, `maxUsesPerCustomer`), and concurrency-safe reservation/redemption/release lifecycle (`CouponUsage`).
- **Promotion Eligibility & Stacking Evaluation**: Evaluating which promotions qualify in a trusted server-side purchasing context, validating coupons, deduplicating promotions across channels, resolving conflicts deterministically by priority and stacking mode, and producing structured `PromotionDiscountInstruction` values.

Promotion explicitly **does NOT** own:
- Authoritative monetary discount calculations, line-level rounding, order-level discount allocation, tax calculation, additional charges, or final payable totals (**owned exclusively by Pricing**).
- Menu catalog definitions, base prices, branch overrides, or item orderability (**owned by Menu**).
- Cart lifecycle, guest sessions, or item display composition (**owned by Cart**).
- Role/permission storage and RBAC evaluation (**owned by Access Control**).
- Organization and Branch lifecycle or profile management (**owned by Organization Management**).
- Order placement or Payment processing (**future contexts**).

---

## 2. Ubiquitous Language

| Term | Definition |
|---|---|
| **Campaign** | A marketing initiative owned by an Organization or Branch that defines a marketing identity, branch execution scope, administrative lifecycle, and validity window for zero or more Promotions. |
| **Promotion** | An independent promotional rule defining discount target, discount effect, activation channels, eligibility criteria, stacking behavior, priority, and validity window. May be standalone (`campaignId = null`) or belong to at most one Campaign (`campaignId != null`). |
| **Coupon** | A customer-facing activation credential (normalized code) linked to exactly one Coupon-capable Promotion, carrying optional branch narrowing, optional validity window, and total/per-customer usage limits. |
| **Coupon Usage** | A tracked reservation or confirmed redemption record (`RESERVED | REDEEMED | RELEASED | EXPIRED`) keyed by an idempotency `reservationKey` to guarantee concurrency-safe capacity enforcement. |
| **Activation Channel** | How a Promotion is triggered: `AUTOMATIC`, `COUPON`, or `AUTOMATIC_AND_COUPON` (both). |
| **Discount Target** | Which portion of an order qualifies: `PRODUCT` (`BRANCH_MENU_ITEM` and/or `MENU_ITEM`), `CATEGORY` (`BRANCH_MENU_CATEGORY` and/or `MENU_CATEGORY`), or `ORDER`. |
| **Discount Effect** | The promotional benefit formula: `PERCENTAGE` (basis points `1..10000` with optional Toman cap) or `FIXED_AMOUNT` (Toman amount with explicit `FixedDiscountApplicationBasis`). |
| **Execution Scope** | Explicit branch targeting boundary: `ALL_ORGANIZATION_BRANCHES` (Organization-owned only) or `SELECTED_BRANCHES` (explicit list of organization branches; strictly `[ownerBranchId]` for Branch-owned resources). |
| **Schedule Window** | Half-open UTC interval `[startsAt, endsAt)` where `startsAt` is inclusive and `endsAt` is exclusive, yielding derived schedule state `NOT_STARTED | ACTIVE | EXPIRED`. |
| **Stacking Policy** | Compatibility mode (`COMBINABLE | EXCLUSIVE | EXCLUSIVE_IN_GROUP`) and numeric `priority` used to resolve conflicts deterministically. |
| **Discount Instruction** | Structured, non-monetary rule descriptor returned by Promotion to Pricing so Pricing computes exact Toman discounts and updates `PriceBreakdown` and `PriceQuote`. |

---

## 3. Bounded Context Boundaries & Dependency Map

```
  CartModule ──────────► PricingModule ──────────► PromotionModule
       │                       │                         │   │   │
       │                       ▼                         │   │   ▼
       └──────────────────► MenuModule ◄─────────────────┘   │ OrganizationManagementModule
                               │                             │
                               ▼                             ▼
                       AccessControlModule ◄─────────────────┘
```

### Dependency Guarantees
1. **Strictly Acyclic**: `Cart -> Pricing -> Promotion -> {Menu, OrganizationManagement, AccessControl}`. Neither `Menu`, `OrganizationManagement`, nor `AccessControl` depends on `Promotion` or `Pricing`. `Promotion` has **zero** imports from `Pricing` or `Cart`.
2. **Inter-Context Contracts & Ports**:
   - `PromotionModule` exports:
     - `PROMOTION_EVALUATION_SERVICE`: Stateless read-only evaluation returning `PromotionDiscountInstruction[]`, coupon validation results, and rejection diagnostics. Consumed by `PricingModule` via `PricingPromotionEvaluationPort`.
     - `PROMOTION_COUPON_USAGE_SERVICE`: Transactional, concurrency-safe coupon validation, reservation, confirmation, release, and stale-reservation expiration contract for trusted checkout workflows (future Order context).
   - `OrganizationManagementModule` exports:
     - `ORGANIZATION_BRANCH_LOOKUP`: Read-only contract exposing `findOrganizationById`, `findBranchById`, `findBranchesByOrganizationAndIds`. Consumed by `PromotionModule` via `PromotionOrganizationReadPort`.
   - `MenuModule` exports:
     - `PUBLIC_BRANCH_MENU_ITEM_LOOKUP` (existing)
     - `PROMOTION_MENU_TARGET_LOOKUP`: Read-only contract validating `MenuItem`, `BranchMenuItem`, `MenuCategory`, and `BranchMenuCategory` ownership/scope and resolving `branchMenuItemId -> { menuItemId, branchMenuCategoryIds, menuCategoryIds }` for active/visible branch categories. Consumed by `PromotionModule` via `PromotionMenuReadPort`.
   - `AccessControlModule` exports:
     - `ACCESS_CONTROL_AUTHORIZATION` (existing). Consumed by `PromotionModule` via `PromotionAuthorizationPort`.

---

## 4. Aggregate Boundaries & Domain Model

### 4.1 Aggregates (`src/contexts/promotion/domain/entities/`)
- **`Campaign`** (Aggregate Root):
  - Fields: `id`, `organizationId`, `ownerType` (`ORGANIZATION | BRANCH`), `ownerBranchId`, `name`, `description`, `scope` (`ExecutionScope`), `schedule` (`ScheduleWindow`), `status` (`CampaignStatus`), `version`, `createdByUserId`, `createdAt`, `updatedAt`.
  - Invariants:
    - `ownerType === BRANCH` requires `ownerBranchId !== null` and `scope` strictly `SELECTED_BRANCHES([ownerBranchId])`.
    - `ownerType === ORGANIZATION` requires `ownerBranchId === null`.
    - `ARCHIVED` campaigns are terminal and immutable.
    - Does **not** embed an array of `Promotion` entities.
- **`Promotion`** (Aggregate Root):
  - Fields: `id`, `organizationId`, `ownerType`, `ownerBranchId`, `campaignId` (`string | null`), `name`, `description`, `scope` (`ExecutionScope`), `schedule` (`ScheduleWindow`), `status` (`PromotionStatus`), `activationMode` (`AUTOMATIC | COUPON | AUTOMATIC_AND_COUPON`), `target` (`DiscountTarget`), `effect` (`DiscountEffect`), `eligibility` (`PromotionEligibilityRules`), `stacking` (`StackingPolicy`), `maxTotalApplications`, `maxApplicationsPerCustomer`, `reservedCount`, `redeemedCount`, `version`, `createdByUserId`, `createdAt`, `updatedAt`.
  - Invariants:
    - Standalone creation sets `campaignId = null` without requiring a Campaign.
    - May attach to at most one Campaign (`campaignId`), validated via `CampaignPromotionCompatibilityPolicy`.
    - `DiscountTarget` + `DiscountEffect` compatibility: e.g., `ORDER` target requires `FIXED_AMOUNT` basis `ONCE_PER_ORDER` (or `PERCENTAGE`); `PRODUCT`/`CATEGORY` targets require at least 1 typed target reference and do not permit `BRANCH_MENU_ITEM` / `BRANCH_MENU_CATEGORY` references under `ALL_ORGANIZATION_BRANCHES` scope.
    - `ARCHIVED` promotions are terminal and cannot be modified, enabled, paused, or attached.
- **`Coupon`** (Aggregate Root):
  - Fields: `id`, `organizationId`, `promotionId`, `ownerType`, `ownerBranchId`, `branchId` (`string | null` optional branch narrowing), `code` (`CouponCode` normalized uppercase), `status` (`ENABLED | PAUSED | ARCHIVED`), `schedule` (`ScheduleWindow | null`), `maxTotalUses`, `maxUsesPerCustomer`, `reservedCount`, `redeemedCount`, `version`, `createdByUserId`, `createdAt`, `updatedAt`.
  - Invariants:
    - Associated with exactly one Promotion (`promotionId`).
    - When `ownerType === BRANCH`, `branchId` must equal `ownerBranchId`.
    - `reservedCount >= 0`, `redeemedCount >= 0`, and if `maxTotalUses !== null`, `reservedCount + redeemedCount <= maxTotalUses`.
    - If `schedule !== null`, `schedule` must fall within the parent Promotion's schedule.
- **`CouponUsage`** (Entity / Aggregate Root for concurrency-isolated usage history):
  - Modeled outside `Coupon` so `Coupon` never loads an unbounded history list.
  - Fields: `id`, `organizationId`, `branchId`, `promotionId`, `couponId`, `customerId`, `reservationKey`, `referenceType`, `referenceId`, `status` (`RESERVED | REDEEMED | RELEASED | EXPIRED`), `reservedAt`, `expiresAt`, `redeemedAt`, `releasedAt`, `releaseReason`, `discountAmountInToman`.

### 4.2 Value Objects (`src/contexts/promotion/domain/value-objects/`)
- `ExecutionScope`: `ALL_ORGANIZATION_BRANCHES` | `SELECTED_BRANCHES` (non-empty deduplicated branch IDs, subset comparison `isSubsetOf`).
- `ScheduleWindow`: `[startsAt, endsAt)` with `startsAt < endsAt`, `isActiveAt(now)`, `isContainedWithin(parent)`, `deriveStatusAt(now)` -> `NOT_STARTED | ACTIVE | EXPIRED`.
- `DiscountTarget`: `PRODUCT` (typed `BRANCH_MENU_ITEM` / `MENU_ITEM` targets), `CATEGORY` (typed `BRANCH_MENU_CATEGORY` / `MENU_CATEGORY` targets), or `ORDER`.
- `DiscountEffect`: `PERCENTAGE` (`percentageBps: 1..10000`, `maxDiscountAmountInToman: > 0 | null`) or `FIXED_AMOUNT` (`amountInToman: > 0`, `applicationBasis: PER_ELIGIBLE_UNIT | ONCE_PER_ELIGIBLE_LINE | ONCE_PER_ORDER`, `maxDiscountAmountInToman: > 0 | null`).
- `PromotionEligibilityRules`: `minOrderSubtotalInToman`, `minEligibleQuantity`, `allowedFulfillmentTypes`.
- `StackingPolicy`: `priority` (`0..100000`), `stackingMode` (`COMBINABLE | EXCLUSIVE | EXCLUSIVE_IN_GROUP`), `exclusivityGroup`.
- `CouponCode`: Normalized trimmed uppercase ASCII token (`^[A-Z0-9_-]{3,32}$`).

### 4.3 Domain Policies & Services
- `CampaignPromotionCompatibilityPolicy`: Verifies org match, ownership boundary compatibility (`BRANCH` campaigns accept `BRANCH` promotions of the same branch; `ORGANIZATION` campaigns accept `ORGANIZATION` promotions), `promotion.scope.isSubsetOf(campaign.scope)`, `promotion.schedule.isContainedWithin(campaign.schedule)`, and non-archived statuses.
- `PromotionEligibilityDomainService`: Pure evaluation of time windows, administrative states, campaign state/scope, branch scope, coupon validity, guest vs authenticated usage limits, fulfillment filter, minimum subtotal, target matching, and minimum eligible quantity; deduplicates promotions triggered by multiple channels.
- `PromotionStackingDomainService`: Deterministic sorting (`priority DESC`, target specificity `PRODUCT > CATEGORY > ORDER`, scope specificity `BRANCH > SELECTED_BRANCHES > ALL`, `createdAt ASC`, `id ASC`) and conflict resolution (`EXCLUSIVE`, `EXCLUSIVE_IN_GROUP`, `COMBINABLE`).
- `PromotionDomainEvent` contracts (`CampaignCreatedEvent`, `CampaignEnabledEvent`, `CampaignPausedEvent`, `CampaignArchivedEvent`, `PromotionCreatedEvent`, `PromotionEnabledEvent`, `PromotionPausedEvent`, `PromotionArchivedEvent`, `CouponCreatedEvent`, `CouponReservedEvent`, `CouponRedeemedEvent`, `CouponReservationReleasedEvent`) emitted with structured application audit logs.

---

## 5. Ownership, Multi-Tenant Scope, and Access Control

### 5.1 Permission Catalog (`12` Granular Delegable Permissions)
- Organization-level (`resourceLevel: ORGANIZATION`, granted to `ORGANIZATION_OWNER`):
  - `organization.campaigns.read`, `organization.campaigns.manage`
  - `organization.promotions.read`, `organization.promotions.manage`
  - `organization.coupons.read`, `organization.coupons.manage`
- Branch-level (`resourceLevel: BRANCH`, granted to `ORGANIZATION_OWNER` and `BRANCH_MANAGER`):
  - `branch.campaigns.read`, `branch.campaigns.manage`
  - `branch.promotions.read`, `branch.promotions.manage`
  - `branch.coupons.read`, `branch.coupons.manage`

### 5.2 Enforcement Rules
- Organization-owned Campaigns, Promotions, and Coupons (`ownerBranchId === null`) can only be viewed/mutated by actors with `organization.<resource>.<read|manage>`. Branch managers have zero access to Organization-owned resources.
- Branch-owned resources (`ownerBranchId === branchId`) can be viewed/mutated by actors with `organization.<resource>.<read|manage>` OR `branch.<resource>.<read|manage>` on that exact `branchId`.
- Attaching or detaching a Promotion to/from a Campaign requires `manage` authority on both resources and enforces all Campaign-Promotion compatibility invariants in Domain and Application layers.
- Ownership and scope are derived exclusively from authorized route params (`:organizationId`, `:branchId`), never from untrusted body fields.

---

## 6. Pricing Integration & Immutable Quote Snapshots

1. **Pricing remains the sole monetary authority**:
   - `PricingQuoteApplicationService` resolves authoritative Menu offerings (`PRICING_MENU_READ_PORT`) and `BranchPricingPolicy`.
   - `PricingCalculationDomainService` resolves effective unit prices, gross line totals, orderable `itemsSubtotal`, and `orderableTotalQuantity`.
   - When orderable items exist on a valid branch (or coupons are supplied), `PricingQuoteApplicationService` calls `PRICING_PROMOTION_EVALUATION_PORT.evaluatePromotions(...)` with trusted server-side lines/totals, authenticated user ID (when authenticated), `fulfillmentType`, and optional caller `couponCodes`.
   - Promotion returns ordered `PromotionDiscountInstruction[]` and coupon validation feedback.
   - `PricingCalculationDomainService` executes all monetary calculations using `BigInt` rational math and `BranchPricingPolicy.roundingMode`:
     - **Stage 1 (Line-level instructions: `PRODUCT`, `CATEGORY`)**: Applied sequentially in instruction order against each eligible line's remaining balance (`>= 0`). Per-promotion `maxDiscountAmountInToman` caps (and `ONCE_PER_ORDER` scoped category/product fixed discounts) are allocated proportionally across qualifying lines using exact `BigInt` Hamilton largest-remainder distribution (`lineOrder ASC` tie-breaker).
     - **Stage 2 (Order-level instructions: `ORDER`)**: Applied sequentially in instruction order against the post-line-discount remaining orderable subtotal (`itemsSubtotal - lineDiscountsTotal`), then allocated proportionally across orderable lines with positive remaining balance (`BigInt` largest-remainder, `lineOrder ASC` tie-breaker).
     - **Stage 3 (Totals & Tax)**: `discountsTotal = lineDiscountsTotal + orderDiscountsTotal`, `discountedItemsSubtotal = itemsSubtotal - discountsTotal`, `taxableAmount = discountedItemsSubtotal (+ taxableCharges if SUBTOTAL_AND_TAXABLE_CHARGES)`, `taxAmount = TaxRate.calculateTaxAmount(taxableAmount, roundingMode)`, `finalTotal = discountedItemsSubtotal + chargesTotal + taxAmount`.
   - **Authoritative issuance (`POST /pricing/quotes` / `issueOrderQuote`)** rejects explicitly requested `couponCodes` that fail validation or stacking (`422`), and `issueOrderQuote` supports atomic coupon reservation (`couponReservation`) with compensating release on persistence failure. `previewQuote`, `/promotions/evaluate`, and `/promotions/coupons/validate` return non-fatal coupon feedback without consuming coupon quota.
2. **Immutable Quote Snapshots (`prisma/models/pricing.prisma`)**:
   - `PriceQuote` persists `couponUsageReservationKey`, `lineDiscountsTotalInToman`, `orderDiscountsTotalInToman`, `discountsTotalInToman`, and `discountedItemsSubtotalInToman`.
   - `PriceQuoteLine` persists `lineDiscountTotalInToman`, `orderDiscountAllocatedInToman`, `totalDiscountInToman`, and `discountedLineTotalInToman`.
   - `PriceQuoteAppliedPromotion` + `PriceQuotePromotionLineAllocation` store immutable snapshots of every applied promotion (`promotionId`, `promotionName`, `promotionVersion`, `campaignId`, `campaignName`, `activationSource`, `couponId`, `couponCode`, target/effect snapshot, `discountAmountInToman`, and per-line allocations) so historical quotes never drift when promotions or campaigns are later modified, paused, or archived.
3. **Cart Integration**:
   - `CartPricingSummaryReadModel` and `CartResponseDto` surface `lineDiscountsTotalInToman`, `orderDiscountsTotalInToman`, `discountsTotalInToman`, `discountedSubtotalInToman`, and `appliedPromotions` (from automatic promotions evaluated via `CART_PRICING_PORT`), and `CartItemReadModel` exposes `discountTotalInToman` and `discountedLineTotalInToman`, while keeping Cart free of coupon consumption.
