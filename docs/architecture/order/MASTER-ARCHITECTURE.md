# Order Bounded Context — Master Architecture

> Status: **V1 Implemented and Verified**  
> Location: [`src/contexts/order/`](../../../src/contexts/order/)

---

## 1. Overview

### Purpose
The **Order Bounded Context** owns the end-to-end lifecycle of customer orders in Tarkhineh—from checkout conversion out of an active shopping cart (`PlaceOrderFromCart`) through branch acceptance (`ConfirmOrder`), kitchen preparation (`StartPreparingOrder`, `MarkOrderReady`), fulfillment completion (`CompleteOrder`), and customer/staff cancellation (`CancelOrderByCustomer`, `CancelOrderByStaff`).

### Domain Responsibilities & Context Boundaries
- **Owned by Order**:
  - Order aggregate identity (`Order`, human-friendly `OrderNumber` `ORD-YYYYMMDD-XXXXXXXX`).
  - Order lifecycle state machine (`PENDING -> CONFIRMED -> PREPARING -> READY -> COMPLETED`, or `-> CANCELLED`), lifecycle timestamps, cancellation attribution (`CUSTOMER | STAFF | SYSTEM`), and sequential transition audit log (`OrderStatusHistory`).
  - Customer fulfillment invariants (`DELIVERY | PICKUP | DINE_IN`) and contact/delivery address snapshots.
  - Immutable historical line-item and branch snapshots (`branchSnapshot`, `nameFa`, `nameEn`, `imageId`) plus financial reconciliation over authoritative pricing breakdown snapshots.
  - Promotion reservation state tracking (`promotionReservationKey`, `NONE | RESERVED | REDEEMED | RELEASED`).
  - Checkout idempotency scoped per `(customerId, idempotencyKey)` with canonical `requestFingerprint` verification.
- **Explicitly NOT owned by Order**:
  - Shopping carts & guest sessions (**owned by Cart**).
  - Price resolution, taxes, branch charges, rounding, discount allocation, or quote generation (**owned exclusively by Pricing**).
  - Campaigns, promotions, coupon validation, eligibility rules, or quota/usage ledgers (**owned exclusively by Promotion**).
  - Menu catalog, availability toggles, or item prices (**owned by Menu**).
  - Organizations, branches, or memberships (**owned by Organization Management**).
  - Users and authentication tokens (**owned by Identity Access**).
  - Role definitions and permissions (**owned by Access Control**).
  - Email payload encryption, outbox retries, and SMTP transport (**owned by Outbound Email**).
  - Payment processing or courier dispatch/tracking (**deferred future bounded contexts**; Order intentionally does not introduce a Delivery BC).

---

## 2. Domain Architecture (`src/contexts/order/domain/`)

Zero dependencies on NestJS, Prisma, or other bounded contexts' domain/infrastructure layers.

### Aggregate Root & Entities
- **`Order`** (`entities/order.entity.ts`, extends `Entity<UniqueId>`):
  - Enforces minimum 1 item, unique `branchMenuItemId` and `lineOrder` per order, exact financial reconciliation across items/charges/promotions/tax/finalTotal, chronological lifecycle timestamps, monotonic continuous `statusHistory`, optimistic concurrency `version`, and promotion reservation consistency (`appliedPromotions.length > 0` requires non-null `promotionReservationKey`).
  - Controlled transitions: `confirm`, `startPreparing`, `markReady`, `complete`, `cancelByCustomer`, `cancelByStaff`, `cancelBySystem`, plus non-mutating pre-flight validation guards `assertCanCancelByCustomer` and `assertCanCancelByStaff`.
  - Records domain events collected via `pullDomainEvents()`.
- **`OrderItem`** (`entities/order-item.entity.ts`, extends `Entity<UniqueId>`):
  - Stores immutable Menu snapshot (`branchMenuItemId`, `menuItemId`, `nameFa`, `nameEn`, `imageId`), `OrderQuantity`, `lineOrder`, and `OrderItemPricing`.

### Value Objects (`value-objects/`)
- `OrderNumber`: crypto-random Crockford-style daily identifier (`ORD-YYYYMMDD-[2-9A-HJ-NP-Z]{8}`).
- `OrderMoney`: non-negative safe-integer Toman value object with `BigInt` overflow protection (`OrderCalculationOverflowError`).
- `OrderQuantity`: positive safe integer (`>= 1`).
- `OrderBranchSnapshot`: `{ branchId, organizationId, nameFa, nameEn }`.
- `OrderCustomerContact`: `{ name, phoneNumber }` enforcing international E.164 format (`/^\+[1-9]\d{1,14}$/`) when phone is provided.
- `OrderDeliveryAddress`: `{ addressLine, city, postalCode, unit, deliveryNotes }`.
- `OrderFulfillmentDetails`: enforces cross-field fulfillment rules:
  - `DELIVERY`: requires `deliveryAddress`, recipient `contact.name`, and E.164 `contact.phoneNumber`; forbids `tableNumber`.
  - `PICKUP`: forbids both `deliveryAddress` and `tableNumber`.
  - `DINE_IN`: forbids `deliveryAddress`; permits optional `tableNumber`.
- `OrderItemPricing`: validates `priceSource` (`BASE_PRICE | BRANCH_OVERRIDE`), `effectiveUnitPrice * quantity = lineTotal`, and `totalDiscount = lineDiscountTotal + orderDiscountAllocated <= lineTotal`.
- `OrderAppliedCharge`, `OrderAppliedPromotionSnapshot`, `OrderPromotionLineAllocation`: immutable charge & promotion breakdown snapshots verifying `discountAmount = sum(lineAllocations)` and coupon/effect configuration invariants.
- `OrderPricingBreakdown`: verifies `discountsTotal = lineDiscountsTotal + orderDiscountsTotal`, `discountedItemsSubtotal = itemsSubtotal - discountsTotal`, charge & promotion sums, tax basis (`ITEMS_SUBTOTAL | SUBTOTAL_AND_TAXABLE_CHARGES`), boundary tax rates (`0`, `10000`), and `finalTotal = discountedItemsSubtotal + chargesTotal + taxAmount`.
- `OrderCancellationDetails` & `OrderStatusHistoryEntry`: immutable attribution and transition history records.

### Domain State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: PlaceOrder (CUSTOMER) / promo RESERVED or NONE
    PENDING --> CONFIRMED: ConfirmOrder (STAFF) / promo RESERVED -> REDEEMED
    CONFIRMED --> PREPARING: StartPreparing (STAFF)
    PREPARING --> READY: MarkReady (STAFF)
    READY --> COMPLETED: CompleteOrder (STAFF)

    PENDING --> CANCELLED: CancelByCustomer / Staff / System (RESERVED -> RELEASED)
    CONFIRMED --> CANCELLED: CancelByStaff (REDEEMED preserved)
    PREPARING --> CANCELLED: CancelByStaff (REDEEMED preserved)
    READY --> CANCELLED: CancelByStaff (REDEEMED preserved)

    COMPLETED --> [*]
    CANCELLED --> [*]
```

### Domain Errors & Events
- **Domain Errors**: `InvalidOrderDataError` (`422`), `OrderCalculationOverflowError` (`422`), `OrderStatusTransitionNotAllowedError` (`409`), `OrderCancellationNotAllowedError` (`409`), `OrderCustomerMismatchError` (`403`).
- **Domain Events (`OrderDomainEvent`)**: `order.placed`, `order.confirmed`, `order.preparing_started`, `order.ready`, `order.completed`, `order.cancelled`.

---

## 3. Application Architecture (`src/contexts/order/application/`)

Uses `@nestjs/cqrs` (`@CommandHandler`, `@QueryHandler`) with shared `TRANSACTION_RUNNER`, `CLOCK`, `LOGGER_PORT`, and `PaginationProvider`.

### Ports (`ports/`)
- `ORDER_REPOSITORY_PORT` (`OrderRepository`): aggregate read/save/optimistic-locked update.
- `ORDER_READ_REPOSITORY_PORT` (`OrderReadRepository`): paginated lightweight summary projections.
- `ORDER_CART_PORT` (`OrderCartPort`): customer cart lookup & transactional `CONVERTED` state transition.
- `ORDER_MENU_READ_PORT` (`OrderMenuReadPort`): branch status & item snapshot lookup (`nameFa`, `nameEn`, `imageId`, `isOrderable`).
- `ORDER_PRICING_PORT` (`OrderPricingPort`): delegates checkout quoting & promo reservation to Pricing (`PRICING_QUOTE_SERVICE.issueOrderQuote`).
- `ORDER_PROMOTION_PORT` (`OrderPromotionPort`): confirms or releases held promotion/coupon reservations (`PROMOTION_USAGE_SERVICE`).
- `ORDER_CUSTOMER_PORT` (`OrderCustomerPort`): verifies customer status and reads contact/email profile.
- `ORDER_ORGANIZATION_BRANCH_PORT` (`OrderOrganizationBranchPort`): validates org & branch scoping.
- `ORDER_AUTHORIZATION_PORT` (`OrderAuthorizationPort`): delegates staff RBAC checks to Access Control.
- `ORDER_NOTIFICATION_PORT` (`OrderNotificationPort`): enqueues transactional emails via Outbound Email outbox.

### Commands & Queries
- **Commands**:
  - `PlaceOrderFromCartCommand` -> `PlaceOrderFromCartHandler`
  - `ConfirmOrderCommand` -> `ConfirmOrderHandler`
  - `StartPreparingOrderCommand` -> `StartPreparingOrderHandler`
  - `MarkOrderReadyCommand` -> `MarkOrderReadyHandler`
  - `CompleteOrderCommand` -> `CompleteOrderHandler`
  - `CancelOrderByCustomerCommand` -> `CancelOrderByCustomerHandler`
  - `CancelOrderByStaffCommand` -> `CancelOrderByStaffHandler`
- **Queries**:
  - `GetCustomerOrderByIdQuery` -> `GetCustomerOrderByIdHandler`
  - `ListCustomerOrdersQuery` -> `ListCustomerOrdersHandler`
  - `GetBranchOrderByIdQuery` -> `GetBranchOrderByIdHandler`
  - `ListBranchOrdersQuery` -> `ListBranchOrdersHandler`
  - `ListOrganizationOrdersQuery` -> `ListOrganizationOrdersHandler`

---

## 4. Infrastructure Architecture (`src/contexts/order/infrastructure/`)

### Prisma Persistence (`prisma/models/order.prisma`)
Six internal models with zero cross-context Prisma `@relation`s (external IDs stored as indexed scalars):
- `Order` (`orders`)
- `OrderItem` (`order_items`)
- `OrderAppliedCharge` (`order_applied_charges`)
- `OrderAppliedPromotion` (`order_applied_promotions`)
- `OrderPromotionLineAllocation` (`order_promotion_line_allocations`)
- `OrderStatusHistory` (`order_status_history`, ordered deterministically by `sequence`)

### Constraints, Indexes & Concurrency
- Partial unique index `orders_sourceCartId_key` (`WHERE "sourceCartId" IS NOT NULL`): ensures one cart produces at most one order.
- Partial unique index `orders_customer_idempotency_key` (`WHERE "idempotencyKey" IS NOT NULL`): enforces `(customerId, idempotencyKey)` uniqueness.
- Unique index on `pricingQuoteId` and `orderNumber`.
- PostgreSQL `CHECK` constraints validating non-empty IDs, non-negative `BigInt` monetary values, item/version bounds, idempotency pair presence, fulfillment invariants (`DELIVERY` address + contact, `PICKUP` / `DINE_IN` exclusions), and cancellation column consistency.
- Optimistic locking via `Order.version` checked inside `updateMany({ where: { id, version: expectedVersion } })` (`OrderConcurrencyConflictError` on zero count).
- Migrations:
  - `20261220083911_add_order_context`
  - `20261220085200_align_order_pricing_snapshot_enums`

---

## 5. Cross-Context Integrations

`OrderModule` forms a clean acyclic dependency graph (DAG) with zero reverse dependencies:

- **Cart**: Added `CART_CHECKOUT_SERVICE` (`src/contexts/cart/contracts/cart-checkout.contract.ts`, `PrismaCartCheckoutService`) exported by `CartModule`, reusing `Cart.markAsConverted(orderId)` inside the Order checkout transaction.
- **Pricing**: Consumes `PRICING_QUOTE_SERVICE.issueOrderQuote` (`PricingContextOrderPricingAdapter`).
- **Promotion**: Consumes `PROMOTION_USAGE_SERVICE.confirmRedemptions` and `releaseReservations` (`PromotionContextOrderPromotionAdapter`).
- **Menu**: Consumes `PUBLIC_BRANCH_MENU_ITEM_LOOKUP` (`MenuContextOrderMenuReadAdapter`).
- **Organization Management**: Consumes `ORGANIZATION_BRANCH_LOOKUP` (`OrganizationContextOrderBranchAdapter`).
- **Identity Access**: Extended `IDENTITY_ACCESS_USER_LOOKUP` backward-compatibly with `findProfileById` (`IdentityContextOrderCustomerAdapter`).
- **Access Control**: Added `ORGANIZATION_ORDERS_READ`, `ORGANIZATION_ORDERS_MANAGE`, `BRANCH_ORDERS_READ`, and `BRANCH_ORDERS_MANAGE` (90 total permissions) in `permission-catalog.ts` and `prisma/seed/access-control-seed.ts`; consumed via `ACCESS_CONTROL_AUTHORIZATION` (`AccessControlOrderAuthorizationAdapter`).
- **Outbound Email**: Registered template `order.status-update` v1 (`OrderStatusUpdateEmailTemplate`) in `OutboundEmailModule`; enqueues messages transactionally via `OUTBOUND_EMAIL_ENQUEUE` when a customer has a verified email (`OutboundEmailOrderNotificationAdapter`).

---

## 6. Business Workflows

### End-to-End Checkout Workflow (`PlaceOrderFromCartHandler`)

```mermaid
sequenceDiagram
    actor C as Customer
    participant API as CustomerOrdersController
    participant H as PlaceOrderFromCartHandler
    participant DB as OrderRepo + CartCheckout + Outbox (TX)
    participant Menu as Menu Lookup
    participant Pricing as Pricing (issueOrderQuote)
    participant Promo as Promotion Usage Service

    C->>API: POST /orders (Idempotency-Key?, body)
    API->>H: PlaceOrderFromCartCommand
    H->>DB: findByIdempotencyKey(customerId, key)
    alt Found with matching fingerprint
        DB-->>H: Existing Order
        H-->>C: 201 Existing OrderDetailResponseDto
    else Not found
        H->>H: Validate active customer & OrderFulfillmentDetails VO
        H->>DB: CartCheckout.findCheckoutCartForCustomer
        H->>Menu: loadBranchItemsSnapshot (branch active & all items orderable)
        H->>Pricing: issueOrderQuote (attemptKey, reservationKey="order:"+orderId)
        Pricing->>Promo: reservePromotionUsages (RESERVED)
        Pricing-->>H: Immutable PriceQuote snapshot
        H->>H: Order.create (financial & item reconciliation)
        alt Atomic DB TX succeeds
            H->>DB: save(Order) + Cart.markAsConverted(orderId) + Outbox.enqueue
            H-->>C: 201 Created (OrderDetailResponseDto)
        else DB TX or Cart conversion fails
            H->>Promo: releaseReservations(RESERVED -> RELEASED)
            Note over H,DB: If concurrent Idempotency/Cart race, resolve winner via findByIdempotencyKey
            H-->>C: Winner Order (if identical retry) or 409/422 error
        end
    end
```

---

## 7. API Endpoints (`src/contexts/order/presentation/http/`)

All endpoints require authentication (`@Auth(AuthType.Bearer, AuthType.Cookie)`) and strict DTO validation (`forbidNonWhitelisted: true`).

### Customer Endpoints (`CustomerOrdersController`, `/orders`)
- `POST /orders`: Place order from customer cart (`Idempotency-Key` optional header) -> `201 Created` (`OrderDetailResponseDto`).
- `GET /orders`: List authenticated customer orders (`page`, `pageSize`, `branchId`, `status`, `fulfillmentType`) -> `200 OK` (`PaginatedOrderSummaryResponseDto`).
- `GET /orders/:orderId`: Get customer order details (owner-only `403` / `404`) -> `200 OK` (`OrderDetailResponseDto`).
- `POST /orders/:orderId/cancel`: Cancel customer `PENDING` order (`reason` required) -> `200 OK` (`OrderDetailResponseDto`).

### Organization & Branch Staff Endpoints (`BranchOrdersController`, `/organizations/:organizationId`)
- `GET /organizations/:organizationId/orders`: List org orders (`ORGANIZATION_ORDERS_READ | ORGANIZATION_ORDERS_MANAGE`) -> `200 OK`.
- `GET /organizations/:organizationId/branches/:branchId/orders`: List branch orders (`ORGANIZATION_ORDERS_* | BRANCH_ORDERS_*`) -> `200 OK`.
- `GET /organizations/:organizationId/branches/:branchId/orders/:orderId`: Get branch order detail (`ORGANIZATION_ORDERS_* | BRANCH_ORDERS_*`) -> `200 OK`.
- `POST /organizations/:organizationId/branches/:branchId/orders/:orderId/confirm`: Confirm `PENDING` order & redeem promo reservations -> `200 OK`.
- `POST /organizations/:organizationId/branches/:branchId/orders/:orderId/start-preparing`: `CONFIRMED -> PREPARING` -> `200 OK`.
- `POST /organizations/:organizationId/branches/:branchId/orders/:orderId/mark-ready`: `PREPARING -> READY` -> `200 OK`.
- `POST /organizations/:organizationId/branches/:branchId/orders/:orderId/complete`: `READY -> COMPLETED` -> `200 OK`.
- `POST /organizations/:organizationId/branches/:branchId/orders/:orderId/cancel`: Staff cancel (`PENDING | CONFIRMED | PREPARING | READY`) -> `200 OK`.

---

## 8. Testing & Verification

- **Unit Tests**:
  - Domain: `src/contexts/order/domain/value-objects/order-value-objects.spec.ts` (7 tests), `src/contexts/order/domain/entities/order.entity.spec.ts` (5 tests).
  - Application: `place-order-from-cart.handler.spec.ts` (5 tests), `order-lifecycle.handlers.spec.ts` (4 tests), `order-queries.handler.spec.ts` (2 tests).
  - Cross-Context Extensions: `prisma-cart-checkout.service.spec.ts` (2 tests), `order-status-update.template.spec.ts` (2 tests).
- **Integration Tests**: `test/integration/order/prisma-order-and-cross-context.integration.spec.ts` (4 PostgreSQL tests covering aggregate round-trip, optimistic concurrency, partial unique indexes, SQL `CHECK` constraints, atomic `Order + Cart` TX rollback, and `IdentityAccessUserLookup`).
- **E2E Tests**: `test/e2e/order/order.e2e-spec.ts` (2 full-stack workflows covering checkout, Cart conversion, OutboundEmail outbox, historical immutability after Menu mutations, idempotency replay/conflict, multi-tenant/branch RBAC, promotion redemption & cancellation release, expired reservation rejection on confirm, and failed checkout Cart preservation).
- Commands:
  ```bash
  npx vitest run src/contexts/order/ src/contexts/cart/infrastructure/checkout/ src/contexts/outbound-email/application/templates/order/
  npm run test:integration -- test/integration/order/prisma-order-and-cross-context.integration.spec.ts
  npm run test:e2e -- test/e2e/order/order.e2e-spec.ts
  ```
