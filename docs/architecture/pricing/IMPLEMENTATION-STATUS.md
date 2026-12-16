# Pricing Bounded Context (V1) — Implementation Status

## 1. Implementation Summary

- **Context Directory**: `src/contexts/pricing/`
- **Prisma Schema**: `prisma/models/pricing.prisma`
- **Migration**: `prisma/migrations/20261216160702_add_pricing_context/migration.sql` (applied to `tarkhineh_db` and `tarkhineh_test`)
- **Module Registration**: `PricingModule` registered in `src/app.module.ts` and imported by `CartModule` (`src/contexts/cart/cart.module.ts`)

## 2. Implemented Components

### Domain (`src/contexts/pricing/domain/`)
- Types: `pricing-currency`, `rounding-mode`, `price-source`, `charge-type`, `charge-applicability`, `fulfillment-type`, `tax-calculation-basis`, `quote-purpose`, `price-quote-status`
- Errors: `PRICING_ERROR_CODE`, `InvalidPricingDataError`, `PricingOfferingNotFoundError`, `PricingOfferingNotOrderableError`, `PricingBranchMismatchError`, `PricingCalculationOverflowError`
- Value Objects: `Money`, `UnitPrice`, `PricingQuantity`, `TaxRate`, `ResolvedUnitPrice`, `PricedLineItem`, `AppliedCharge`, `BranchChargeRule`, `TaxSummary`, `PriceBreakdown`
- Policies & Services: `EffectivePriceResolutionPolicy`, `RoundingPolicy`, `PricingCalculationDomainService`
- Entities / Aggregates: `BranchPricingPolicy`, `PriceQuote`

### Application & Contracts (`src/contexts/pricing/application/`, `contracts/`)
- Contract: `PRICING_QUOTE_SERVICE` (`src/contexts/pricing/contracts/pricing-quote.contract.ts`)
- Ports: `PRICING_MENU_READ_PORT`, `BRANCH_PRICING_POLICY_REPOSITORY_PORT`, `PRICE_QUOTE_REPOSITORY_PORT`, `PRICING_POLICY_AUTHORIZATION_PORT`
- Service & Mapper: `PricingQuoteApplicationService`, `PricingReadModelMapper`
- Commands: `UpsertBranchPricingPolicyCommand/Handler`, `IssuePriceQuoteCommand/Handler`
- Queries: `GetBranchPricingPolicyQuery/Handler`, `PreviewPriceQuoteQuery/Handler`, `GetPriceQuoteByIdQuery/Handler`

### Infrastructure & Presentation (`src/contexts/pricing/infrastructure/`, `presentation/`)
- Repositories & Mappers: `PrismaBranchPricingPolicyRepository`, `PrismaPriceQuoteRepository`, `PrismaBranchPricingPolicyMapper`, `PrismaPriceQuoteMapper`
- Adapters: `MenuContextPricingMenuReadAdapter`, `PricingPolicyAuthorizationAdapter`
- HTTP Controllers & DTOs: `BranchPricingPoliciesController`, `PriceQuotesController`, request/response DTOs

### Integrations
- **Menu**: `PublicBranchMenuItemLookupItem` and `PrismaPublicBranchMenuItemLookupRepository` extended with `basePriceInToman` and `priceOverrideInToman`.
- **Cart**: `CartMenuOffering` stripped of `effectivePriceInToman`; `CART_PRICING_PORT` (`PricingContextCartPricingAdapter`) added; `CartReadModelAssembler` migrated to consume `PricingQuoteService` with zero monetary formulas remaining in Cart; `CartReadModel` and `CartResponseDto` expose `pricing`.

---

## 3. Testing Structure & Commands

- **Unit Tests (`src/contexts/pricing/**/*.spec.ts`)**:
  ```bash
  npx vitest run src/contexts/pricing/
  ```
- **Integration Tests (`test/integration/pricing/prisma-pricing-repositories.integration.spec.ts`)**:
  ```bash
  npx vitest run --config ./vitest.config.integration.ts test/integration/pricing/
  ```
- **E2E Tests (`test/e2e/pricing/pricing.e2e-spec.ts`)**:
  ```bash
  npx vitest run --config ./vitest.config.e2e.ts test/e2e/pricing/
  ```
- **Build & Lint**:
  ```bash
  npm run build
  npx oxlint --type-aware src/contexts/pricing/ test/integration/pricing/ test/e2e/pricing/
  ```
