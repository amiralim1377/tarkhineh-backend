# Promotion Bounded Context (V1) — Implementation Status

> Status: **V1 Implemented and Verified**

## Context Layout (`src/contexts/promotion/`)

- `domain/`: Pure TypeScript domain model with zero NestJS/Prisma dependencies
  - `types/`: `owner-type`, `execution-scope-type`, `campaign-status`, `promotion-status`, `coupon-status`, `coupon-usage-status`, `schedule-status`, `activation-mode`, `discount-target-type`, `discount-target-reference-type`, `discount-effect-type`, `fixed-discount-application-basis`, `stacking-mode`, `fulfillment-channel`, `eligibility-rejection-reason`
  - `errors/`: `promotion-error-code`, `invalid-campaign-data.error`, `invalid-promotion-data.error`, `invalid-coupon-data.error`, `campaign-promotion-incompatibility.error`, `coupon-usage-limit-exceeded.error`, `promotion-state-transition.error`
  - `value-objects/`: `execution-scope.vo`, `schedule-window.vo`, `discount-target.vo`, `discount-effect.vo`, `promotion-eligibility-rules.vo`, `stacking-policy.vo`, `coupon-code.vo`, `monetary-amount.vo`
  - `entities/`: `campaign.entity`, `promotion.entity`, `coupon.entity`, `coupon-usage.entity`
  - `policies/`: `campaign-promotion-compatibility.policy`
  - `services/`: `promotion-eligibility.domain-service`, `promotion-stacking.domain-service`, `coupon-validation.domain-service`
  - `events/`: `promotion-domain-events`
- `contracts/`: `promotion-evaluation.contract`, `coupon-usage.contract`
- `application/`:
  - `ports/`, `errors/`, `read-models/`, `mappers/promotion-read-model.mapper`
  - `services/`: `promotion-scope-and-target-validator.service`, `promotion-evaluation.application-service`, `coupon-usage.application-service`
  - `commands/`: Campaign (`create`, `update`, `enable`, `pause`, `archive`, `attach-promotion-to-campaign`, `detach-promotion-from-campaign`), Promotion (`create`, `update`, `enable`, `pause`, `archive`), Coupon (`create`, `update`, `enable`, `pause`, `archive`)
  - `queries/`: Campaign (`get-campaign-by-id`, `list-campaigns`, `list-campaign-promotions`), Promotion (`get-promotion-by-id`, `list-promotions`, `preview-promotion-evaluation`), Coupon (`get-coupon-by-id`, `list-coupons`, `get-coupon-usage`)
- `infrastructure/`:
  - `persistence/`: `prisma-campaign.repository`, `prisma-promotion.repository`, `prisma-coupon.repository`, `prisma-coupon-usage.repository` (with `SELECT ... FOR UPDATE`, in-tx stale reservation expiration, advisory-lock serialized coupon code namespace checks, optimistic locking), plus Prisma mappers
  - `authorization/`: `promotion-authorization.adapter`
  - `menu/`: `menu-context-promotion-read.adapter`
  - `organization/`: `organization-context-promotion-read.adapter`
- `presentation/http/`:
  - `controllers/`: `promotion-evaluation.controller`, `campaigns.controller`, `coupons.controller`, `promotions.controller`
  - `dto/`: strictly validated request/response DTOs (`forbidNonWhitelisted: true`)

## Cross-Context Integrations Completed

- `OrganizationManagementModule`: Exported `ORGANIZATION_BRANCH_LOOKUP` (`PrismaOrganizationBranchLookupRepository`).
- `MenuModule`: Exported `PROMOTION_MENU_TARGET_LOOKUP` (`PrismaPromotionMenuTargetLookupRepository`).
- `IdentityAccessModule`: Exported `OptionalPrincipalResolver` for optional verified customer identity on public preview/validation routes.
- `AccessControl`: Added 12 delegable Campaign/Promotion/Coupon permissions across `permission-catalog.ts` and `prisma/seed/access-control-seed.ts` (86 total permissions).
- `PricingModule`: Integrated `PRICING_PROMOTION_EVALUATION_PORT` (`PromotionContextEvaluationAdapter`), BigInt sequential line/order discount math, Hamilton largest-remainder cap & order allocation (`DiscountAllocationPolicy`), tax on `discountedItemsSubtotal`, and `PriceQuoteAppliedPromotion` / `PriceQuotePromotionLineAllocation` snapshots.
- `CartModule`: Surfaced promotion discount summary and line discounts via `CartPricingSummaryReadModel` / `CartResponseDto` without consuming coupons.
- `Prisma`: Added `prisma/models/promotion.prisma`, extended `prisma/models/pricing.prisma`, and created/deployed migration `20261217110640_add_promotion_context_and_pricing_discounts` with existing `PriceQuote` row backfill and PostgreSQL `CHECK` constraints.

## Post-V1 Additions Observed in Codebase (Commit `a1695d4` & Order Integration)

- Added `PromotionUsage` ledger (`prisma/migrations/20261217115500_add_promotion_usage_ledger_and_quote_idempotency`) and `PROMOTION_USAGE_SERVICE` (`src/contexts/promotion/contracts/promotion-usage.contract.ts`) generalizing atomic reservation/redemption/release and BullMQ stale expiration (`PromotionUsageExpirationProcessor`) across both `AUTOMATIC` and `COUPON` promotions.
- `OrderModule` (`OrderContext`) integrates with `PROMOTION_USAGE_SERVICE` for confirming redemptions on branch acceptance (`ConfirmOrder`) and releasing reservations on checkout failure compensation or pre-confirmation cancellation (`CancelOrder`).
