import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { OrganizationManagementModule } from '../organization-management/organization-management.module.js';
import { ArchiveCampaignHandler } from './application/commands/archive-campaign/archive-campaign.handler.js';
import { ArchiveCouponHandler } from './application/commands/archive-coupon/archive-coupon.handler.js';
import { ArchivePromotionHandler } from './application/commands/archive-promotion/archive-promotion.handler.js';
import { AttachPromotionToCampaignHandler } from './application/commands/attach-promotion-to-campaign/attach-promotion-to-campaign.handler.js';
import { CreateCampaignHandler } from './application/commands/create-campaign/create-campaign.handler.js';
import { CreateCouponHandler } from './application/commands/create-coupon/create-coupon.handler.js';
import { CreatePromotionHandler } from './application/commands/create-promotion/create-promotion.handler.js';
import { DetachPromotionFromCampaignHandler } from './application/commands/detach-promotion-from-campaign/detach-promotion-from-campaign.handler.js';
import { EnableCampaignHandler } from './application/commands/enable-campaign/enable-campaign.handler.js';
import { EnableCouponHandler } from './application/commands/enable-coupon/enable-coupon.handler.js';
import { EnablePromotionHandler } from './application/commands/enable-promotion/enable-promotion.handler.js';
import { PauseCampaignHandler } from './application/commands/pause-campaign/pause-campaign.handler.js';
import { PauseCouponHandler } from './application/commands/pause-coupon/pause-coupon.handler.js';
import { PausePromotionHandler } from './application/commands/pause-promotion/pause-promotion.handler.js';
import { UpdateCampaignHandler } from './application/commands/update-campaign/update-campaign.handler.js';
import { UpdateCouponHandler } from './application/commands/update-coupon/update-coupon.handler.js';
import { UpdatePromotionHandler } from './application/commands/update-promotion/update-promotion.handler.js';
import { CAMPAIGN_REPOSITORY_PORT } from './application/ports/campaign.repository.port.js';
import { COUPON_USAGE_REPOSITORY_PORT } from './application/ports/coupon-usage.repository.port.js';
import { COUPON_REPOSITORY_PORT } from './application/ports/coupon.repository.port.js';
import { PROMOTION_AUTHORIZATION_PORT } from './application/ports/promotion-authorization.port.js';
import { PROMOTION_MENU_READ_PORT } from './application/ports/promotion-menu-read.port.js';
import { PROMOTION_ORGANIZATION_READ_PORT } from './application/ports/promotion-organization-read.port.js';
import { PROMOTION_REPOSITORY_PORT } from './application/ports/promotion.repository.port.js';
import { PROMOTION_TRANSACTION_RUNNER } from './application/ports/promotion-transaction.port.js';
import { GetCampaignByIdHandler } from './application/queries/get-campaign-by-id/get-campaign-by-id.handler.js';
import { GetCouponByIdHandler } from './application/queries/get-coupon-by-id/get-coupon-by-id.handler.js';
import { GetCouponUsageHandler } from './application/queries/get-coupon-usage/get-coupon-usage.handler.js';
import { GetPromotionByIdHandler } from './application/queries/get-promotion-by-id/get-promotion-by-id.handler.js';
import { ListCampaignPromotionsHandler } from './application/queries/list-campaign-promotions/list-campaign-promotions.handler.js';
import { ListCampaignsHandler } from './application/queries/list-campaigns/list-campaigns.handler.js';
import { ListCouponsHandler } from './application/queries/list-coupons/list-coupons.handler.js';
import { ListPromotionsHandler } from './application/queries/list-promotions/list-promotions.handler.js';
import { CouponUsageApplicationService } from './application/services/coupon-usage.application-service.js';
import { PromotionEvaluationApplicationService } from './application/services/promotion-evaluation.application-service.js';
import { PromotionScopeAndTargetValidatorService } from './application/services/promotion-scope-and-target-validator.service.js';
import { PromotionUsageExpirationService } from './application/services/promotion-usage-expiration.service.js';
import { PROMOTION_COUPON_USAGE_SERVICE } from './contracts/coupon-usage.contract.js';
import { PROMOTION_EVALUATION_SERVICE } from './contracts/promotion-evaluation.contract.js';
import { PROMOTION_USAGE_SERVICE } from './contracts/promotion-usage.contract.js';
import { PromotionAuthorizationAdapter } from './infrastructure/authorization/promotion-authorization.adapter.js';
import { PromotionUsageExpirationProcessor } from './infrastructure/jobs/promotion-usage-expiration.processor.js';
import { PromotionUsageExpirationScheduler } from './infrastructure/jobs/promotion-usage-expiration.scheduler.js';
import { MenuContextPromotionReadAdapter } from './infrastructure/menu/menu-context-promotion-read.adapter.js';
import { OrganizationContextPromotionReadAdapter } from './infrastructure/organization/organization-context-promotion-read.adapter.js';
import { PrismaCampaignRepository } from './infrastructure/persistence/prisma-campaign.repository.js';
import { PrismaCouponUsageRepository } from './infrastructure/persistence/prisma-coupon-usage.repository.js';
import { PrismaCouponRepository } from './infrastructure/persistence/prisma-coupon.repository.js';
import { PrismaPromotionRepository } from './infrastructure/persistence/prisma-promotion.repository.js';
import { PrismaPromotionTransactionRunner } from './infrastructure/persistence/prisma-promotion-transaction.runner.js';
import { PROMOTION_USAGE_EXPIRATION_QUEUE } from './infrastructure/scheduling/promotion-usage-expiration.constants.js';
import { CampaignsController } from './presentation/http/controllers/campaigns.controller.js';
import { CouponsController } from './presentation/http/controllers/coupons.controller.js';
import { PromotionEvaluationController } from './presentation/http/controllers/promotion-evaluation.controller.js';
import { PromotionsController } from './presentation/http/controllers/promotions.controller.js';

@Module({
  imports: [
    ConfigModule,
    CqrsModule,
    PrismaModule,
    SharedModule,
    IdentityAccessModule,
    AccessControlModule,
    OrganizationManagementModule,
    MenuModule,
    BullModule.registerQueue({
      name: PROMOTION_USAGE_EXPIRATION_QUEUE,
    }),
  ],
  controllers: [
    PromotionEvaluationController,
    CampaignsController,
    CouponsController,
    PromotionsController,
  ],
  providers: [
    // Command Handlers
    CreateCampaignHandler,
    UpdateCampaignHandler,
    EnableCampaignHandler,
    PauseCampaignHandler,
    ArchiveCampaignHandler,
    AttachPromotionToCampaignHandler,
    DetachPromotionFromCampaignHandler,
    CreatePromotionHandler,
    UpdatePromotionHandler,
    EnablePromotionHandler,
    PausePromotionHandler,
    ArchivePromotionHandler,
    CreateCouponHandler,
    UpdateCouponHandler,
    EnableCouponHandler,
    PauseCouponHandler,
    ArchiveCouponHandler,

    // Query Handlers
    GetCampaignByIdHandler,
    ListCampaignsHandler,
    ListCampaignPromotionsHandler,
    GetPromotionByIdHandler,
    ListPromotionsHandler,
    GetCouponByIdHandler,
    ListCouponsHandler,
    GetCouponUsageHandler,

    PromotionScopeAndTargetValidatorService,
    PromotionEvaluationApplicationService,
    CouponUsageApplicationService,
    PromotionUsageExpirationService,
    PromotionUsageExpirationScheduler,
    PromotionUsageExpirationProcessor,

    PromotionScopeAndTargetValidatorService,
    PromotionEvaluationApplicationService,
    CouponUsageApplicationService,
    PromotionUsageExpirationService,
    PromotionUsageExpirationScheduler,
    PromotionUsageExpirationProcessor,
    {
      provide: PROMOTION_AUTHORIZATION_PORT,
      useClass: PromotionAuthorizationAdapter,
    },
    {
      provide: PROMOTION_ORGANIZATION_READ_PORT,
      useClass: OrganizationContextPromotionReadAdapter,
    },
    {
      provide: PROMOTION_MENU_READ_PORT,
      useClass: MenuContextPromotionReadAdapter,
    },
    {
      provide: CAMPAIGN_REPOSITORY_PORT,
      useClass: PrismaCampaignRepository,
    },
    {
      provide: PROMOTION_REPOSITORY_PORT,
      useClass: PrismaPromotionRepository,
    },
    {
      provide: COUPON_REPOSITORY_PORT,
      useClass: PrismaCouponRepository,
    },
    {
      provide: COUPON_USAGE_REPOSITORY_PORT,
      useClass: PrismaCouponUsageRepository,
    },
    {
      provide: PROMOTION_TRANSACTION_RUNNER,
      useClass: PrismaPromotionTransactionRunner,
    },
    {
      provide: PROMOTION_EVALUATION_SERVICE,
      useExisting: PromotionEvaluationApplicationService,
    },
    {
      provide: PROMOTION_COUPON_USAGE_SERVICE,
      useExisting: CouponUsageApplicationService,
    },
    {
      provide: PROMOTION_USAGE_SERVICE,
      useExisting: CouponUsageApplicationService,
    },
  ],
  exports: [
    PROMOTION_EVALUATION_SERVICE,
    PROMOTION_COUPON_USAGE_SERVICE,
    PROMOTION_USAGE_SERVICE,
  ],
})
export class PromotionModule {}
