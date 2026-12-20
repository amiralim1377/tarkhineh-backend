# Pricing Bounded Context (V1) — Implementation Status

## 1. Implementation Summary

- **Context Directory**: `src/contexts/pricing/`
- **Prisma Schema**: `prisma/models/pricing.prisma`
- **Migrations**:
  - `prisma/migrations/20261216160702_add_pricing_context/migration.sql` (applied to `tarkhineh_db` and `tarkhineh_test`)
  - `prisma/migrations/20261216171648_add_price_quote_policy_configured_flag/migration.sql` (applied to `tarkhineh_db` and `tarkhineh_test`)
- **Access Control Registry Seed**: `prisma/seed/access-control-seed.ts` synchronized to `tarkhineh_db` and `tarkhineh_test` (`74` permissions, including 4 granular Pricing permissions)
- **Module Registration**: `PricingModule` registered in `src/app.module.ts` and imported by `CartModule` (`src/contexts/cart/cart.module.ts`)

## 2. Implemented Components

### Domain (`src/contexts/pricing/domain/`)
- Types: `pricing-currency`, `rounding-mode`, `price-source`, `charge-type`, `charge-applicability`, `fulfillment-type`, `tax-calculation-basis`, `quote-purpose`, `price-quote-status`
- Errors: `PRICING_ERROR_CODE`, `InvalidPricingDataError`, `PricingOfferingNotFoundError`, `PricingOfferingMismatchError`, `PricingOfferingNotOrderableError`, `PricingBranchMismatchError`, `PricingCalculationOverflowError`
- Value Objects: `Money`, `UnitPrice`, `PricingQuantity`, `TaxRate`, `ResolvedUnitPrice`, `PricedLineItem`, `AppliedCharge`, `BranchChargeRule`, `TaxSummary`, `PriceBreakdown`
- Policies & Services: `EffectivePriceResolutionPolicy`, `RoundingPolicy`, `PricingCalculationDomainService`
- Entities / Aggregates: `BranchPricingPolicy`, `PriceQuote` (`isPolicyConfigured` invariant on `ISSUED` quotes, explicit charge override protection)

### Application & Contracts (`src/contexts/pricing/application/`, `contracts/`)
- Contract: `PRICING_QUOTE_SERVICE` (`src/contexts/pricing/contracts/pricing-quote.contract.ts`)
- Errors: `PRICING_APPLICATION_ERROR_CODE`, `PricingBranchNotFoundError`, `BranchPricingPolicyNotFoundError`, `BranchPricingPolicyNotConfiguredError`, `PriceQuoteNotFoundError`, `BranchPricingPolicyConcurrencyConflictError`, `PricingForbiddenError`
- Ports: `PRICING_MENU_READ_PORT`, `BRANCH_PRICING_POLICY_REPOSITORY_PORT`, `PRICE_QUOTE_REPOSITORY_PORT`, `PRICING_POLICY_AUTHORIZATION_PORT`
- Service & Mapper: `PricingQuoteApplicationService`, `PricingReadModelMapper`
- Commands: `UpsertBranchPricingPolicyCommand/Handler`, `IssuePriceQuoteCommand/Handler`
- Queries: `GetBranchPricingPolicyQuery/Handler`, `PreviewPriceQuoteQuery/Handler`, `GetPriceQuoteByIdQuery/Handler`

### Infrastructure & Presentation (`src/contexts/pricing/infrastructure/`, `presentation/`)
- Repositories & Mappers: `PrismaBranchPricingPolicyRepository`, `PrismaPriceQuoteRepository`, `PrismaBranchPricingPolicyMapper`, `PrismaPriceQuoteMapper`
- Adapters: `MenuContextPricingMenuReadAdapter`, `PricingPolicyAuthorizationAdapter`
- HTTP Controllers & DTOs: `BranchPricingPoliciesController`, `PriceQuotesController`, request/response DTOs (`taxOverride` and `explicitCharges` removed from HTTP DTOs; `isPolicyConfigured` exposed on `PriceQuoteResponseDto`)

### Integrations
- **Menu**:
  - `PublicBranchMenuItemLookupItem` and `PrismaPublicBranchMenuItemLookupRepository` expose canonical `isOrderable`, `unavailableReason`, `basePriceInToman`, and `priceOverrideInToman`, using shared `resolvePublicBranchMenuItemUnavailableReason`.
  - `PrismaBranchMenuItemReadMapper` enforces positive safe-integer validation (`> 0 && Number.isSafeInteger`).
- **Cart**:
  - `CartMenuOffering` and `MenuContextCartMenuReadAdapter` expose display fields and canonical Menu orderability (`isOrderable`, `unavailableReason`) without pricing data.
  - `CART_PRICING_PORT` (`PricingContextCartPricingAdapter`) preserves line-level `menuItemId`, `isOrderable`, `includedInSubtotal`, `unavailableReason` plus summary `fulfillmentType`, `isPolicyConfigured`, and `isPreliminaryEstimate`.
  - `CartReadModelAssembler.assemble` sources all pricing, orderability, and unavailable reasons exclusively from Pricing and reconciles `branch.isActive` against branch/organization inactive line reasons.
  - `CartResponseDto` (`CartPricingSummaryResponseDto`) surfaces `fulfillmentType`, `isPolicyConfigured`, and `isPreliminaryEstimate`.
- **Access Control**:
  - Registered `ORGANIZATION_PRICING_POLICY_READ`, `ORGANIZATION_PRICING_POLICY_MANAGE` (`delegable: true`), `BRANCH_PRICING_POLICY_READ` (`delegable: true`, granted to `BRANCH_MANAGER`), and `BRANCH_PRICING_POLICY_MANAGE` (`delegable: false`).
  - `PricingPolicyAuthorizationAdapter` enforces these granular permissions exclusively.

---

## 3. Testing Structure & Commands

- **Unit Tests (Pricing, modified Cart & Menu suites)**:
  ```bash
  npx vitest run src/contexts/pricing/ src/contexts/cart/application/services/cart-read-model.assembler.spec.ts src/contexts/cart/infrastructure/pricing/pricing-context-cart-pricing.adapter.spec.ts src/contexts/cart/application/commands/add-cart-item/add-cart-item.handler.spec.ts src/contexts/cart/application/commands/change-cart-item-quantity/change-cart-item-quantity.handler.spec.ts src/contexts/cart/application/queries/get-cart-by-id/get-cart-by-id.handler.spec.ts src/contexts/menu/infrastructure/persistence/mappers/prisma-branch-menu-item-read.mapper.spec.ts
  ```
- **Integration Tests (`test/integration/pricing/prisma-pricing-repositories.integration.spec.ts`)**:
  ```bash
  npm run test:integration -- test/integration/pricing/prisma-pricing-repositories.integration.spec.ts
  ```
- **E2E Tests (`test/e2e/pricing/pricing.e2e-spec.ts` & `test/e2e/cart/cart.e2e-spec.ts`)**:
  ```bash
  npm run test:e2e -- test/e2e/pricing/pricing.e2e-spec.ts test/e2e/cart/cart.e2e-spec.ts
  ```
- **Build, Prisma & Lint**:
  ```bash
  npm run build
  npx prisma validate
  npx oxlint --type-aware src/contexts/pricing/ test/integration/pricing/ test/e2e/pricing/
  ```

---

## 4. Post-V1 Additions Observed in Codebase

- Added `(requestedByUserId, idempotencyKey)` unique quote enforcement (`requestFingerprint` mismatch -> `409 Conflict`), `PriceQuote.usageReservationKey`, and `PricingUsageCompensation` async retry recovery (`PricingCompensationRecoveryService` / `PricingCompensationRecoveryProcessor`) in migration `20261217115500_add_promotion_usage_ledger_and_quote_idempotency`.
- `OrderModule` consumes `PRICING_QUOTE_SERVICE.issueOrderQuote` (`OrderPricingPort` -> `PricingContextOrderPricingAdapter`) to persist immutable financial snapshots onto `Order`.
