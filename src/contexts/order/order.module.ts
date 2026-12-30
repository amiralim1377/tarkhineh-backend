import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { CartModule } from '../cart/cart.module.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { OrganizationManagementModule } from '../organization-management/organization-management.module.js';
import { OutboundEmailModule } from '../outbound-email/outbound-email.module.js';
import { PaymentModule } from '../payment/payment.module.js';
import { PricingModule } from '../pricing/pricing.module.js';
import { PromotionModule } from '../promotion/promotion.module.js';
import { CancelOrderByCustomerHandler } from './application/commands/cancel-order-by-customer/cancel-order-by-customer.handler.js';
import { CancelOrderByStaffHandler } from './application/commands/cancel-order-by-staff/cancel-order-by-staff.handler.js';
import { CompleteOrderHandler } from './application/commands/complete-order/complete-order.handler.js';
import { ConfirmOrderHandler } from './application/commands/confirm-order/confirm-order.handler.js';
import { MarkOrderReadyHandler } from './application/commands/mark-order-ready/mark-order-ready.handler.js';
import {
  ORDER_CHECKOUT_POLICY,
  PlaceOrderFromCartHandler,
  type OrderCheckoutPolicyConfig,
} from './application/commands/place-order-from-cart/place-order-from-cart.handler.js';
import { StartPreparingOrderHandler } from './application/commands/start-preparing-order/start-preparing-order.handler.js';
import { ORDER_AUTHORIZATION_PORT } from './application/ports/order-authorization.port.js';
import { ORDER_CART_PORT } from './application/ports/order-cart.port.js';
import { ORDER_CUSTOMER_PORT } from './application/ports/order-customer.port.js';
import { ORDER_MENU_READ_PORT } from './application/ports/order-menu-read.port.js';
import { ORDER_NOTIFICATION_PORT } from './application/ports/order-notification.port.js';
import { ORDER_ORGANIZATION_BRANCH_PORT } from './application/ports/order-organization-branch.port.js';
import { ORDER_PRICING_PORT } from './application/ports/order-pricing.port.js';
import { ORDER_PROMOTION_PORT } from './application/ports/order-promotion.port.js';
import { ORDER_READ_REPOSITORY_PORT } from './application/ports/order-read.repository.port.js';
import { ORDER_REPOSITORY_PORT } from './application/ports/order.repository.port.js';
import { GetBranchOrderByIdHandler } from './application/queries/get-branch-order-by-id/get-branch-order-by-id.handler.js';
import { GetCustomerOrderByIdHandler } from './application/queries/get-customer-order-by-id/get-customer-order-by-id.handler.js';
import { ListBranchOrdersHandler } from './application/queries/list-branch-orders/list-branch-orders.handler.js';
import { ListCustomerOrdersHandler } from './application/queries/list-customer-orders/list-customer-orders.handler.js';
import { ListOrganizationOrdersHandler } from './application/queries/list-organization-orders/list-organization-orders.handler.js';
import { AccessControlOrderAuthorizationAdapter } from './infrastructure/authorization/access-control-order-authorization.adapter.js';
import { CartContextOrderCartAdapter } from './infrastructure/cart/cart-context-order-cart.adapter.js';
import { IdentityContextOrderCustomerAdapter } from './infrastructure/identity/identity-context-order-customer.adapter.js';
import { MenuContextOrderMenuReadAdapter } from './infrastructure/menu/menu-context-order-menu-read.adapter.js';
import { OutboundEmailOrderNotificationAdapter } from './infrastructure/notifications/outbound-email-order-notification.adapter.js';
import { OrganizationContextOrderBranchAdapter } from './infrastructure/organization/organization-context-order-branch.adapter.js';
import { PrismaOrderReadRepository } from './infrastructure/persistence/prisma-order-read.repository.js';
import { PrismaOrderRepository } from './infrastructure/persistence/prisma-order.repository.js';
import { PricingContextOrderPricingAdapter } from './infrastructure/pricing/pricing-context-order-pricing.adapter.js';
import { PromotionContextOrderPromotionAdapter } from './infrastructure/promotion/promotion-context-order-promotion.adapter.js';
import { BranchOrdersController } from './presentation/http/controllers/branch-orders.controller.js';
import { CustomerOrdersController } from './presentation/http/controllers/customer-orders.controller.js';

@Module({
  imports: [
    CqrsModule,
    ConfigModule,
    PrismaModule,
    SharedModule,
    CartModule,
    PricingModule,
    PromotionModule,
    MenuModule,
    OrganizationManagementModule,
    IdentityAccessModule,
    AccessControlModule,
    OutboundEmailModule,
    PaymentModule,
  ],
  controllers: [CustomerOrdersController, BranchOrdersController],
  providers: [
    // Command handlers
    PlaceOrderFromCartHandler,
    ConfirmOrderHandler,
    StartPreparingOrderHandler,
    MarkOrderReadyHandler,
    CompleteOrderHandler,
    CancelOrderByCustomerHandler,
    CancelOrderByStaffHandler,

    // Query handlers
    GetCustomerOrderByIdHandler,
    ListCustomerOrdersHandler,
    GetBranchOrderByIdHandler,
    ListBranchOrdersHandler,
    ListOrganizationOrdersHandler,

    // Persistence & cross-context ports
    {
      provide: ORDER_REPOSITORY_PORT,
      useClass: PrismaOrderRepository,
    },
    {
      provide: ORDER_READ_REPOSITORY_PORT,
      useClass: PrismaOrderReadRepository,
    },
    {
      provide: ORDER_CART_PORT,
      useClass: CartContextOrderCartAdapter,
    },
    {
      provide: ORDER_MENU_READ_PORT,
      useClass: MenuContextOrderMenuReadAdapter,
    },
    {
      provide: ORDER_PRICING_PORT,
      useClass: PricingContextOrderPricingAdapter,
    },
    {
      provide: ORDER_PROMOTION_PORT,
      useClass: PromotionContextOrderPromotionAdapter,
    },
    {
      provide: ORDER_CUSTOMER_PORT,
      useClass: IdentityContextOrderCustomerAdapter,
    },
    {
      provide: ORDER_ORGANIZATION_BRANCH_PORT,
      useClass: OrganizationContextOrderBranchAdapter,
    },
    {
      provide: ORDER_AUTHORIZATION_PORT,
      useClass: AccessControlOrderAuthorizationAdapter,
    },
    {
      provide: ORDER_NOTIFICATION_PORT,
      useClass: OutboundEmailOrderNotificationAdapter,
    },
    {
      provide: ORDER_CHECKOUT_POLICY,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): OrderCheckoutPolicyConfig => ({
        promotionReservationTtlSeconds: configService.getOrThrow<number>(
          'ORDER_PROMOTION_RESERVATION_TTL_SECONDS',
        ),
      }),
    },
  ],
})
export class OrderModule {}
