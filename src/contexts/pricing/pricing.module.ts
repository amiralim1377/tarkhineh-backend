import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { PromotionModule } from '../promotion/promotion.module.js';
import { IssuePriceQuoteHandler } from './application/commands/issue-price-quote/issue-price-quote.handler.js';
import { UpsertBranchPricingPolicyHandler } from './application/commands/upsert-branch-pricing-policy/upsert-branch-pricing-policy.handler.js';
import { BRANCH_PRICING_POLICY_REPOSITORY_PORT } from './application/ports/branch-pricing-policy.repository.port.js';
import { PRICE_QUOTE_REPOSITORY_PORT } from './application/ports/price-quote.repository.port.js';
import { PRICING_MENU_READ_PORT } from './application/ports/pricing-menu-read.port.js';
import { PRICING_POLICY_AUTHORIZATION_PORT } from './application/ports/pricing-policy-authorization.port.js';
import { PRICING_PROMOTION_EVALUATION_PORT } from './application/ports/pricing-promotion-evaluation.port.js';
import { PRICING_USAGE_COMPENSATION_REPOSITORY_PORT } from './application/ports/pricing-usage-compensation.repository.port.js';
import { GetBranchPricingPolicyHandler } from './application/queries/get-branch-pricing-policy/get-branch-pricing-policy.handler.js';
import { GetPriceQuoteByIdHandler } from './application/queries/get-price-quote-by-id/get-price-quote-by-id.handler.js';
import { PreviewPriceQuoteHandler } from './application/queries/preview-price-quote/preview-price-quote.handler.js';
import { PricingCompensationRecoveryService } from './application/services/pricing-compensation-recovery.service.js';
import { PricingQuoteApplicationService } from './application/services/pricing-quote.application-service.js';
import { PRICING_QUOTE_SERVICE } from './contracts/pricing-quote.contract.js';
import { PricingPolicyAuthorizationAdapter } from './infrastructure/authorization/pricing-policy-authorization.adapter.js';
import { PricingCompensationRecoveryProcessor } from './infrastructure/jobs/pricing-compensation-recovery.processor.js';
import { PricingCompensationRecoveryScheduler } from './infrastructure/jobs/pricing-compensation-recovery.scheduler.js';
import { MenuContextPricingMenuReadAdapter } from './infrastructure/menu/menu-context-pricing-menu-read.adapter.js';
import { PrismaBranchPricingPolicyRepository } from './infrastructure/persistence/prisma-branch-pricing-policy.repository.js';
import { PrismaPriceQuoteRepository } from './infrastructure/persistence/prisma-price-quote.repository.js';
import { PrismaPricingUsageCompensationRepository } from './infrastructure/persistence/prisma-pricing-usage-compensation.repository.js';
import { PromotionContextEvaluationAdapter } from './infrastructure/promotion/promotion-context-evaluation.adapter.js';
import { PRICING_COMPENSATION_RECOVERY_QUEUE } from './infrastructure/scheduling/pricing-compensation-recovery.constants.js';
import { BranchPricingPoliciesController } from './presentation/http/controllers/branch-pricing-policies.controller.js';
import { PriceQuotesController } from './presentation/http/controllers/price-quotes.controller.js';

@Module({
  imports: [
    ConfigModule,
    CqrsModule,
    BullModule.registerQueue({
      name: PRICING_COMPENSATION_RECOVERY_QUEUE,
    }),
    PrismaModule,
    SharedModule,
    AccessControlModule,
    IdentityAccessModule,
    MenuModule,
    PromotionModule,
  ],
  controllers: [BranchPricingPoliciesController, PriceQuotesController],
  providers: [
    // Application services
    PricingQuoteApplicationService,
    PricingCompensationRecoveryService,

    // Scheduled jobs & processors
    PricingCompensationRecoveryScheduler,
    PricingCompensationRecoveryProcessor,

    // Command handlers
    UpsertBranchPricingPolicyHandler,
    IssuePriceQuoteHandler,

    // Query handlers
    GetBranchPricingPolicyHandler,
    PreviewPriceQuoteHandler,
    GetPriceQuoteByIdHandler,

    // Ports & adapters
    {
      provide: PRICING_MENU_READ_PORT,
      useClass: MenuContextPricingMenuReadAdapter,
    },
    {
      provide: BRANCH_PRICING_POLICY_REPOSITORY_PORT,
      useClass: PrismaBranchPricingPolicyRepository,
    },
    {
      provide: PRICE_QUOTE_REPOSITORY_PORT,
      useClass: PrismaPriceQuoteRepository,
    },
    {
      provide: PRICING_USAGE_COMPENSATION_REPOSITORY_PORT,
      useClass: PrismaPricingUsageCompensationRepository,
    },
    {
      provide: PRICING_POLICY_AUTHORIZATION_PORT,
      useClass: PricingPolicyAuthorizationAdapter,
    },
    {
      provide: PRICING_PROMOTION_EVALUATION_PORT,
      useClass: PromotionContextEvaluationAdapter,
    },
    {
      provide: PRICING_QUOTE_SERVICE,
      useExisting: PricingQuoteApplicationService,
    },
  ],
  exports: [PRICING_QUOTE_SERVICE],
})
export class PricingModule {}
