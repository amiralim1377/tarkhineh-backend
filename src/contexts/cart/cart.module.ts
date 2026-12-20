import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { SharedModule } from '../../shared/shared.module.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { PricingModule } from '../pricing/pricing.module.js';
import { AddCartItemHandler } from './application/commands/add-cart-item/add-cart-item.handler.js';
import { ChangeCartItemQuantityHandler } from './application/commands/change-cart-item-quantity/change-cart-item-quantity.handler.js';
import { ClaimGuestCartHandler } from './application/commands/claim-guest-cart/claim-guest-cart.handler.js';
import { ClearCartHandler } from './application/commands/clear-cart/clear-cart.handler.js';
import { ExpireCartHandler } from './application/commands/expire-cart/expire-cart.handler.js';
import { MarkCartAbandonedHandler } from './application/commands/mark-cart-abandoned/mark-cart-abandoned.handler.js';
import { MergeGuestCartHandler } from './application/commands/merge-guest-cart/merge-guest-cart.handler.js';
import { RemoveCartItemHandler } from './application/commands/remove-cart-item/remove-cart-item.handler.js';
import { ReplaceCartHandler } from './application/commands/replace-cart/replace-cart.handler.js';
import { CART_MENU_READ_PORT } from './application/ports/cart-menu-read.port.js';
import { CART_PRICING_PORT } from './application/ports/cart-pricing.port.js';
import { CART_UNIT_OF_WORK_PORT } from './application/ports/cart-unit-of-work.port.js';
import { CART_REPOSITORY_PORT } from './application/ports/cart.repository.port.js';
import {
  GUEST_CART_SESSION_POLICY,
  type GuestCartSessionPolicy,
} from './application/ports/guest-cart-session-policy.port.js';
import { GUEST_CART_SESSION_REPOSITORY_PORT } from './application/ports/guest-cart-session.repository.port.js';
import { GetActiveCartHandler } from './application/queries/get-active-cart/get-active-cart.handler.js';
import { GetCartByIdHandler } from './application/queries/get-cart-by-id/get-cart-by-id.handler.js';
import { CartReadModelAssembler } from './application/services/cart-read-model.assembler.js';
import { GuestCartSessionAuthenticator } from './application/services/guest-cart-session-authenticator.service.js';
import { CART_CHECKOUT_SERVICE } from './contracts/cart-checkout.contract.js';
import { PrismaCartCheckoutService } from './infrastructure/checkout/prisma-cart-checkout.service.js';
import { MenuContextCartMenuReadAdapter } from './infrastructure/menu/menu-context-cart-menu-read.adapter.js';
import { PricingContextCartPricingAdapter } from './infrastructure/pricing/pricing-context-cart-pricing.adapter.js';
import { PrismaCartRepository } from './infrastructure/persistence/prisma-cart.repository.js';
import { PrismaCartUnitOfWork } from './infrastructure/persistence/prisma-cart.unit-of-work.js';
import { PrismaGuestCartSessionRepository } from './infrastructure/persistence/prisma-guest-cart-session.repository.js';
import { CartActorResolver } from './presentation/http/auth/cart-actor.resolver.js';
import { CartController } from './presentation/http/controllers/cart.controller.js';
import { GuestCartTransferService } from './application/services/guest-cart-transfer.service.js';
import { BullModule } from '@nestjs/bullmq';
import { CartExpirationScheduler } from './infrastructure/jobs/cart-expiration.scheduler.js';
import { CartLifecycleProcessor } from './infrastructure/jobs/cart-expiration.processor.js';
import { CartLifecyclePolicy } from './domain/policies/cart-lifecycle.policy.js';
import { CartLifecycleService } from './application/services/cart-lifecycle.service.js';
import { CART_EXPIRATION_QUEUE } from './infrastructure/scheduling/cart-expiration.constants.js';
@Module({
  imports: [
    ConfigModule,
    CqrsModule,
    PrismaModule,
    SharedModule,
    IdentityAccessModule,
    MenuModule,
    PricingModule,
    BullModule.registerQueue({
      name: CART_EXPIRATION_QUEUE,
    }),
  ],
  controllers: [CartController],
  providers: [
    // Application services
    CartReadModelAssembler,
    GuestCartSessionAuthenticator,
    GuestCartTransferService,
    CartLifecycleProcessor,
    CartExpirationScheduler,
    CartLifecycleService,

    // Presentation helpers
    CartActorResolver,

    // Command handlers
    AddCartItemHandler,
    ChangeCartItemQuantityHandler,
    RemoveCartItemHandler,
    ClearCartHandler,
    ClaimGuestCartHandler,
    MergeGuestCartHandler,
    ReplaceCartHandler,
    MarkCartAbandonedHandler,
    ExpireCartHandler,

    // Query handlers
    GetActiveCartHandler,
    GetCartByIdHandler,

    // Ports & adapters
    {
      provide: CART_REPOSITORY_PORT,
      useClass: PrismaCartRepository,
    },
    {
      provide: GUEST_CART_SESSION_REPOSITORY_PORT,
      useClass: PrismaGuestCartSessionRepository,
    },
    {
      provide: CART_CHECKOUT_SERVICE,
      useClass: PrismaCartCheckoutService,
    },
    {
      provide: CART_UNIT_OF_WORK_PORT,
      useClass: PrismaCartUnitOfWork,
    },
    {
      provide: CART_MENU_READ_PORT,
      useClass: MenuContextCartMenuReadAdapter,
    },
    {
      provide: CART_PRICING_PORT,
      useClass: PricingContextCartPricingAdapter,
    },
    {
      provide: GUEST_CART_SESSION_POLICY,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): GuestCartSessionPolicy => ({
        ttlSeconds: configService.getOrThrow<number>(
          'GUEST_CART_SESSION_TTL_SECONDS',
        ),
      }),
    },
    {
      provide: CartLifecyclePolicy,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): CartLifecyclePolicy =>
        new CartLifecyclePolicy({
          abandonmentAfterSeconds: configService.getOrThrow<number>(
            'CART_ABANDONMENT_TTL_SECONDS',
          ),
          expirationAfterSeconds: configService.getOrThrow<number>(
            'CART_INACTIVITY_TTL_SECONDS',
          ),
        }),
    },
  ],
  exports: [CART_CHECKOUT_SERVICE],
})
export class CartModule {}
