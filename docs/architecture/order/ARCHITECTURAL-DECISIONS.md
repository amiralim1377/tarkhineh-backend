# Order Bounded Context — Architectural Decisions

## AD-1: Single Order Aggregate Boundary vs Detached Pricing/History Entities
- **Decision**: `Order` acts as the single Aggregate Root encapsulating `OrderItem` entities, immutable `OrderPricingBreakdown` (`OrderAppliedCharge`, `OrderAppliedPromotionSnapshot`, `OrderPromotionLineAllocation`), `OrderFulfillmentDetails`, `OrderCancellationDetails`, and chronological `OrderStatusHistoryEntry` items.
- **Rationale**: Keeps every lifecycle invariant, financial cross-reconciliation, promotion reservation status synchronization, and status audit entry protected under a single transactional optimistic concurrency boundary (`Order.version`), while keeping all data local to Order without foreign-key coupling to mutable external tables.

## AD-2: Immutable Snapshots of Menu, Branch, and Pricing State
- **Decision**: Order stores immutable copies of Menu item identity/display metadata (`nameFa`, `nameEn`, `imageId`), branch names (`branchNameFa`, `branchNameEn`), and complete Pricing financial breakdown & promotion/line allocation snapshots directly in Order tables.
- **Rationale**: Future menu edits, price changes, branch renames, archive toggles, or Cart/PriceQuote updates can never rewrite historical receipts or accounting records. Order delegates all monetary math to Pricing (`issueOrderQuote`) and enforces structural balance invariants without duplicating calculation rules.

## AD-3: Promotion Reservation on PlaceOrder vs Redemption on ConfirmOrder
- **Decision**: `PlaceOrderFromCart` places an order in `PENDING` status while holding `PromotionUsage`/`CouponUsage` rows in `RESERVED` state (via `PriceQuoteService.issueOrderQuote`). Branch acceptance (`ConfirmOrder`: `PENDING -> CONFIRMED`) confirms redemptions (`RESERVED -> REDEEMED`), whereas customer/staff cancellation while `PENDING` calls `releaseReservations` (`RESERVED -> RELEASED`). Staff cancellation after `CONFIRMED` preserves the `REDEEMED` promotion ledger.
- **Rationale**: Tarkhineh does not yet have a Payment bounded context, and Promotion intentionally prohibits releasing `REDEEMED` usages. Holding `RESERVED` while `PENDING` lets customer self-cancellation or restaurant rejection cleanly return single-use coupon capacity, while committing to `REDEEMED` upon branch acceptance ensures accepted orders permanently consume promotional quota.
- **Expiration Handling**: If a `PENDING` order sits unconfirmed past `ORDER_PROMOTION_RESERVATION_TTL_SECONDS` (default `900`s) and Promotion's background job expires the usages (`EXPIRED`), `ConfirmOrder` rejects confirmation with `409 Conflict` (`ORDER.PROMOTION_RESERVATION_EXPIRED`) without mutating the order, while `CancelOrder` releases idempotently and transitions cleanly to `CANCELLED`.

## AD-4: Per-Attempt Pricing Idempotency Key Under Customer Checkout Idempotency
- **Decision**: `Order` enforces caller idempotency per `(customerId, idempotencyKey)` with canonical SHA-256 `requestFingerprint` verification BEFORE invoking Pricing. Each fresh checkout attempt calls `PricingQuoteService.issueOrderQuote` using an attempt-scoped key `order-attempt:<orderId>` and `reservationKey: order:<orderId>`.
- **Rationale**: Passing the customer's `Idempotency-Key` directly to `Pricing` would poison retries if `PlaceOrder` rolled back after `issueOrderQuote` and released the promotion reservation (`Pricing` would replay the released quote on retry). Checking `(customerId, idempotencyKey)` in `Order` first—plus inspecting `findByIdempotencyKey` after concurrent `DuplicateOrderCartError` / `DuplicateOrderIdempotencyError` collisions and releasing speculative reservations on losers—eliminates both retry poisoning and race duplicates.

## AD-5: Atomic Transaction Across Order Save, Cart Conversion, and Email Outbox
- **Decision**: Extending `CartModule` with an application contract (`CART_CHECKOUT_SERVICE`) accepting Tarkhineh's shared opaque `TransactionContext` enables `PlaceOrderFromCartHandler` to save `Order`, call `Cart.markAsConverted(orderId)` via `Cart` domain rules, and enqueue `OutboundEmailMessage` outbox notifications in one PostgreSQL transaction (`TRANSACTION_RUNNER`), with compensating `releaseReservations` if any step fails after `issueOrderQuote`.
- **Rationale**: Matches `OrganizationManagement` + `AccessControl` (`OrganizationOwnerRoleProvisioner`) + `OutboundEmail` (`OutboundEmailEnqueue`). Prevents split-brain states where an order exists while the customer's cart stays active, without introducing cross-context Prisma queries or circular module dependencies.

## AD-6: Separated Customer vs Branch/Organization HTTP API & Identity Verification
- **Decision**: Customer endpoints (`/orders/**`) bind `customerId` strictly from the verified `AuthenticatedPrincipal` (`@CurrentUser()`), validate `IdentityAccessUserLookup.findProfileById` returns `ACTIVE`, and enforce resource ownership (`order.customerId === principal.userId`). Staff endpoints (`/organizations/:organizationId/.../orders/...`) enforce org/branch hierarchy checks plus granular Access Control permissions (`ORGANIZATION_ORDERS_*`, `BRANCH_ORDERS_*`).
- **Rationale**: Prevents staff members from mixing customer self-service endpoints with branch operations, and guarantees branch managers of Branch A cannot access org-wide orders or Branch B orders.

## AD-7: Deferred Capabilities & Boundaries
- **Payment Bounded Context**: Order currently assumes immediate order commitment without an external payment gateway/capture workflow (`PENDING` awaits branch acceptance directly). Adding a Payment context later can either introduce `AWAITING_PAYMENT` prior to `PENDING` or hook payment capture into `ConfirmOrder`.
- **Delivery Bounded Context**: Fulfillment captures delivery address, recipient contact, pickup, or table number only; rider assignment, route ETA, and GPS tracking remain excluded by design.
- **Unconfirmed Order Auto-Expiry**: Automated cancellation of stale `PENDING` orders is deferred until business SLA rules are established.
