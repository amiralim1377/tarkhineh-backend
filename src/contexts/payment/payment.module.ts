import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AccessControlModule } from '../access-control/access-control.module.js';
import { OrderPaymentContractModule } from '../order/order-payment-contract.module.js';
import { OrganizationManagementModule } from '../organization-management/organization-management.module.js';
import {
  CancelPaymentHandler,
  InitiatePaymentHandler,
  ProcessPaymentCallbackHandler,
  ReconcilePaymentHandler,
  VerifyPaymentHandler,
} from './application/commands/payment.commands.js';
import {
  ApproveRefundHandler,
  CancelRefundHandler,
  CompleteManualRefundHandler,
  EscalateRefundToManualHandler,
  FailManualRefundHandler,
  RejectRefundHandler,
  RequestRefundHandler,
  RetryRefundHandler,
} from './application/commands/refund.commands.js';
import {
  ConfigureBranchRoutingPolicyHandler,
  ConfigureOrganizationRoutingPolicyHandler,
  CreateMerchantAccountHandler,
  DeactivateMerchantAccountHandler,
  UpdateMerchantAccountHandler,
} from './application/commands/routing.commands.js';
import {
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  PAYMENT_ROUTING_POLICY_REPOSITORY_PORT,
} from './application/ports/merchant-and-routing.repository.port.js';
import { PAYMENT_GATEWAY_REGISTRY } from './application/ports/payment-gateway.port.js';
import { PAYMENT_OPERATIONS_PORT } from './application/ports/payment-operations.port.js';
import { PAYMENT_SECRET_RESOLVER_PORT } from './application/ports/payment-secret-resolver.port.js';
import {
  GATEWAY_HEALTH_REPOSITORY_PORT,
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT,
  PAYMENT_CONFIG_PORT,
  PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_ORGANIZATION_BRANCH_PORT,
  PAYMENT_OUTBOX_REPOSITORY_PORT,
  PAYMENT_OUTBOX_SINK_PORT,
  PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT,
} from './application/ports/payment-supporting.ports.js';
import { PAYMENT_REPOSITORY_PORT } from './application/ports/payment.repository.port.js';
import { REFUND_REPOSITORY_PORT } from './application/ports/refund.repository.port.js';
import {
  GetAvailablePaymentGatewaysHandler,
  GetPaymentByIdHandler,
  GetPaymentByOrderIdHandler,
  GetRefundByIdHandler,
  GetRoutingPolicyHandler,
  ListMerchantAccountsHandler,
  ListPaymentsHandler,
  ListRefundsHandler,
} from './application/queries/payment.queries.js';
import { PaymentBranchRejectionService } from './application/services/payment-branch-rejection.service.js';
import { PaymentExpirationService } from './application/services/payment-expiration.service.js';
import {
  LocalLogPaymentOutboxSink,
  PaymentOutboxDispatcherService,
} from './application/services/payment-outbox-dispatcher.service.js';
import { PaymentOperationsService } from './application/services/payment-operations.service.js';
import { PaymentReconciliationService } from './application/services/payment-reconciliation.service.js';
import { PaymentRefundExecutionService } from './application/services/payment-refund-execution.service.js';
import { PaymentRoutingService } from './application/services/payment-routing.service.js';
import { PaymentSettlementService } from './application/services/payment-settlement.service.js';
import { PAYMENT_BRANCH_REJECTION_CONTRACT } from './contracts/payment-branch-rejection.contract.js';
import { AccessControlPaymentAuthorizationAdapter } from './infrastructure/authorization/access-control-payment-authorization.adapter.js';
import { PaymentConfigAdapter } from './infrastructure/config/payment-config.adapter.js';
import { FakePaymentGatewayAdapter } from './infrastructure/gateways/fake-payment-gateway.adapter.js';
import { DefaultPaymentGatewayRegistry } from './infrastructure/gateways/payment-gateway.registry.js';
import {
  PAYMENT_EXPIRATION_QUEUE,
  PAYMENT_OUTBOX_QUEUE,
  PAYMENT_RECONCILIATION_QUEUE,
  PaymentExpirationProcessor,
  PaymentJobsScheduler,
  PaymentOutboxProcessor,
  PaymentReconciliationProcessor,
} from './infrastructure/jobs/payment-background.jobs.js';
import { OrderContextPaymentAdapter } from './infrastructure/order/order-context-payment.adapter.js';
import { OrganizationContextPaymentBranchAdapter } from './infrastructure/organization/organization-context-payment-branch.adapter.js';
import {
  PrismaMerchantAccountRepository,
  PrismaPaymentRoutingPolicyRepository,
} from './infrastructure/persistence/prisma-merchant-and-routing.repository.js';
import {
  PrismaGatewayHealthRepository,
  PrismaPaymentCallbackInboxRepository,
  PrismaPaymentInitiationOperationRepository,
  PrismaPaymentOutboxRepository,
  PrismaPaymentSettlementRecoveryRepository,
} from './infrastructure/persistence/prisma-payment-supporting.repositories.js';
import { PrismaPaymentOperationsRepository } from './infrastructure/persistence/prisma-payment-operations.repository.js';
import { PrismaPaymentRepository } from './infrastructure/persistence/prisma-payment.repository.js';
import { PrismaRefundRepository } from './infrastructure/persistence/prisma-refund.repository.js';
import { EnvPaymentSecretResolver } from './infrastructure/secrets/env-payment-secret.resolver.js';
import {
  CustomerPaymentsController,
  PaymentCallbacksController,
} from './presentation/http/controllers/customer-payments.controller.js';
import { PaymentAdminController } from './presentation/http/controllers/payment-admin.controller.js';

@Module({
  imports: [
    ConfigModule,
    CqrsModule,
    BullModule.registerQueue(
      { name: PAYMENT_RECONCILIATION_QUEUE },
      { name: PAYMENT_EXPIRATION_QUEUE },
      { name: PAYMENT_OUTBOX_QUEUE },
    ),
    PrismaModule,
    SharedModule,
    OrderPaymentContractModule,
    OrganizationManagementModule,
    AccessControlModule,
  ],
  controllers: [
    CustomerPaymentsController,
    PaymentCallbacksController,
    PaymentAdminController,
  ],
  providers: [
    // Application services
    PaymentRoutingService,
    PaymentSettlementService,
    PaymentRefundExecutionService,
    PaymentReconciliationService,
    PaymentExpirationService,
    PaymentOutboxDispatcherService,
    LocalLogPaymentOutboxSink,
    PaymentOperationsService,
    PaymentBranchRejectionService,

    // Background jobs
    PaymentJobsScheduler,
    PaymentReconciliationProcessor,
    PaymentExpirationProcessor,
    PaymentOutboxProcessor,

    // Command handlers
    InitiatePaymentHandler,
    ProcessPaymentCallbackHandler,
    VerifyPaymentHandler,
    ReconcilePaymentHandler,
    CancelPaymentHandler,
    CreateMerchantAccountHandler,
    UpdateMerchantAccountHandler,
    DeactivateMerchantAccountHandler,
    ConfigureOrganizationRoutingPolicyHandler,
    ConfigureBranchRoutingPolicyHandler,
    RequestRefundHandler,
    ApproveRefundHandler,
    RejectRefundHandler,
    CancelRefundHandler,
    RetryRefundHandler,
    EscalateRefundToManualHandler,
    CompleteManualRefundHandler,
    FailManualRefundHandler,

    // Query handlers
    GetAvailablePaymentGatewaysHandler,
    GetPaymentByIdHandler,
    GetPaymentByOrderIdHandler,
    ListPaymentsHandler,
    ListMerchantAccountsHandler,
    GetRoutingPolicyHandler,
    GetRefundByIdHandler,
    ListRefundsHandler,

    // Gateway adapters & registry
    FakePaymentGatewayAdapter,
    {
      provide: PAYMENT_GATEWAY_REGISTRY,
      inject: [ConfigService, FakePaymentGatewayAdapter],
      useFactory: (
        configService: ConfigService,
        fakeAdapter: FakePaymentGatewayAdapter,
      ): DefaultPaymentGatewayRegistry => {
        const registry = new DefaultPaymentGatewayRegistry();
        const nodeEnv = configService.get<string>('NODE_ENV') ?? 'development';
        const enableFake = configService.get<string>(
          'PAYMENT_ENABLE_FAKE_GATEWAY',
        );
        // Never register the Fake gateway in production!
        if (nodeEnv !== 'production' && enableFake !== 'false') {
          registry.register(fakeAdapter);
        }
        return registry;
      },
    },

    // Ports & adapters
    { provide: PAYMENT_REPOSITORY_PORT, useClass: PrismaPaymentRepository },
    {
      provide: MERCHANT_ACCOUNT_REPOSITORY_PORT,
      useClass: PrismaMerchantAccountRepository,
    },
    {
      provide: PAYMENT_ROUTING_POLICY_REPOSITORY_PORT,
      useClass: PrismaPaymentRoutingPolicyRepository,
    },
    { provide: REFUND_REPOSITORY_PORT, useClass: PrismaRefundRepository },
    {
      provide: GATEWAY_HEALTH_REPOSITORY_PORT,
      useClass: PrismaGatewayHealthRepository,
    },
    {
      provide: PAYMENT_CALLBACK_INBOX_REPOSITORY_PORT,
      useClass: PrismaPaymentCallbackInboxRepository,
    },
    {
      provide: PAYMENT_INITIATION_OPERATION_REPOSITORY_PORT,
      useClass: PrismaPaymentInitiationOperationRepository,
    },
    {
      provide: PAYMENT_SETTLEMENT_RECOVERY_REPOSITORY_PORT,
      useClass: PrismaPaymentSettlementRecoveryRepository,
    },
    {
      provide: PAYMENT_OUTBOX_REPOSITORY_PORT,
      useClass: PrismaPaymentOutboxRepository,
    },
    {
      provide: PAYMENT_OPERATIONS_PORT,
      useClass: PrismaPaymentOperationsRepository,
    },
    {
      provide: PAYMENT_OUTBOX_SINK_PORT,
      useExisting: LocalLogPaymentOutboxSink,
    },
    {
      provide: PAYMENT_SECRET_RESOLVER_PORT,
      useClass: EnvPaymentSecretResolver,
    },
    { provide: PAYMENT_CONFIG_PORT, useClass: PaymentConfigAdapter },
    { provide: PAYMENT_ORDER_PORT, useClass: OrderContextPaymentAdapter },
    {
      provide: PAYMENT_ORGANIZATION_BRANCH_PORT,
      useClass: OrganizationContextPaymentBranchAdapter,
    },
    {
      provide: PAYMENT_AUTHORIZATION_PORT,
      useClass: AccessControlPaymentAuthorizationAdapter,
    },
    {
      provide: PAYMENT_BRANCH_REJECTION_CONTRACT,
      useExisting: PaymentBranchRejectionService,
    },
  ],
  exports: [PAYMENT_BRANCH_REJECTION_CONTRACT],
})
export class PaymentModule {}
