# Order Bounded Context — Implementation Status

> Status: **Implemented and Verified**

## Context Layout (`src/contexts/order/`)

- `domain/`: Pure TypeScript domain model with zero NestJS/Prisma/cross-context dependencies:
  - `types/`: `order-status.type`, `order-fulfillment-type.type`, `order-lifecycle-actor-type.type`, `order-promotion-reservation-status.type`, `order-pricing-snapshot.type`, `order-promotion-snapshot.type`
  - `errors/`: `order-error-code`, `invalid-order-data.error`, `order-calculation-overflow.error`, `order-status-transition-not-allowed.error`, `order-cancellation-not-allowed.error`, `order-customer-mismatch.error`
  - `events/`: `order-domain-events` (`order.placed`, `order.confirmed`, `order.preparing_started`, `order.ready`, `order.completed`, `order.cancelled`)
  - `value-objects/`: `order-validation.helper`, `order-number.vo`, `order-money.vo`, `order-quantity.vo`, `order-branch-snapshot.vo`, `order-customer-contact.vo`, `order-delivery-address.vo`, `order-fulfillment-details.vo`, `order-item-pricing.vo`, `order-applied-charge.vo`, `order-applied-promotion.vo`, `order-pricing-breakdown.vo`, `order-cancellation-details.vo`, `order-status-history-entry.vo`
  - `entities/`: `order-item.entity`, `order.entity`
- `application/`:
  - `ports/`: `order.repository.port`, `order-read.repository.port`, `order-cart.port`, `order-menu-read.port`, `order-pricing.port`, `order-promotion.port`, `order-customer.port`, `order-organization-branch.port`, `order-authorization.port`, `order-notification.port`
  - `errors/`: `order-application-error-code` and 19 explicit semantic `ApplicationError` subclasses
  - `read-models/` & `mappers/`: `order.read-model`, `order-read-model.mapper`
  - `commands/`: `place-order-from-cart`, `confirm-order`, `start-preparing-order`, `mark-order-ready`, `complete-order`, `cancel-order-by-customer`, `cancel-order-by-staff`, shared `order-lifecycle.helper`
  - `queries/`: `get-customer-order-by-id`, `list-customer-orders`, `get-branch-order-by-id`, `list-branch-orders`, `list-organization-orders`
- `infrastructure/`:
  - `persistence/`: `prisma-order.repository`, `prisma-order-read.repository`, `prisma-order-unique-constraint.util`, `mappers/prisma-order.mapper`
  - Adapters: `cart/cart-context-order-cart.adapter`, `menu/menu-context-order-menu-read.adapter`, `pricing/pricing-context-order-pricing.adapter`, `promotion/promotion-context-order-promotion.adapter`, `identity/identity-context-order-customer.adapter`, `organization/organization-context-order-branch.adapter`, `authorization/access-control-order-authorization.adapter`, `notifications/outbound-email-order-notification.adapter`
- `presentation/http/`:
  - `controllers/`: `customer-orders.controller`, `branch-orders.controller`
  - `dto/`: `order-params.dto`, `order-request.dto`, `order-response.dto`
- `order.module.ts`, registered in `src/app.module.ts`.

## Prisma & Cross-Context Integrations Completed

- `prisma/models/order.prisma`: 6 tables (`orders`, `order_items`, `order_applied_charges`, `order_applied_promotions`, `order_promotion_line_allocations`, `order_status_history`), 14 `Order*` enums.
- Forward migrations: `20261220083911_add_order_context`, `20261220085200_align_order_pricing_snapshot_enums` (applied cleanly to dev DB and `tarkhineh_test`; `prisma migrate diff --from-config-datasource --to-schema prisma` confirms zero drift).
- `CartModule`: Added & exported `CART_CHECKOUT_SERVICE` (`src/contexts/cart/contracts/cart-checkout.contract.ts`, `PrismaCartCheckoutService`).
- `IdentityAccessModule`: Extended `IDENTITY_ACCESS_USER_LOOKUP` with `findProfileById` (`PrismaIdentityAccessUserLookup`).
- `AccessControl` & Seed: Added `ORGANIZATION_ORDERS_READ`, `ORGANIZATION_ORDERS_MANAGE`, `BRANCH_ORDERS_READ`, `BRANCH_ORDERS_MANAGE` (90 total permissions synced via `npm run seed:ac`).
- `OutboundEmailModule`: Registered `ORDER_STATUS_UPDATE` (`order.status-update` v1) RTL template + view (`OrderStatusUpdateEmailTemplate`, `OrderStatusUpdateEmailView`).
- `Config`: Added `ORDER_PROMOTION_RESERVATION_TTL_SECONDS` (default `900`) to `src/config/env.schema.ts`.

## Documentation Discrepancies Identified & Recorded

While studying the existing documentation under `docs/`, the following discrepancies against actual code/migrations were observed and noted:
- `docs/architecture/promotion/IMPLEMENTATION-STATUS.md` and `docs/architecture/pricing/IMPLEMENTATION-STATUS.md` predated commit `a1695d4` / migration `20261217115500_add_promotion_usage_ledger_and_quote_idempotency`, which introduced unified `PromotionUsage` (`PROMOTION_USAGE_SERVICE`) for both automatic and coupon promotions, BullMQ stale-usage expiration, `PricingUsageCompensation` async retry recovery, and `PriceQuote.(requestedByUserId, idempotencyKey)` uniqueness enforcement. Both status documents have now been annotated with post-V1 integration notes.
