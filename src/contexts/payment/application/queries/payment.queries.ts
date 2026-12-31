import { Inject } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';

import type { PaginatedResult } from '../../../../shared/application/pagination/contracts/pagination.contract.js';
import { PaginationProvider } from '../../../../shared/application/pagination/pagination.provider.js';
import type {
  PaymentStatus,
  RefundStatus,
} from '../../domain/types/payment.types.js';
import {
  PaymentAuthorizationDeniedError,
  PaymentBranchNotFoundError,
  PaymentNotFoundError,
  PaymentOrderNotFoundError,
  PaymentRoutingPolicyNotFoundError,
  RefundNotFoundError,
} from '../errors/payment-application.errors.js';
import { PaymentReadModelMapper } from '../mappers/payment-read-model.mapper.js';
import {
  MERCHANT_ACCOUNT_REPOSITORY_PORT,
  PAYMENT_ROUTING_POLICY_REPOSITORY_PORT,
  type MerchantAccountRepository,
  type PaymentRoutingPolicyRepository,
} from '../ports/merchant-and-routing.repository.port.js';
import {
  PAYMENT_SECRET_RESOLVER_PORT,
  type PaymentSecretResolverPort,
} from '../ports/payment-secret-resolver.port.js';
import {
  PAYMENT_AUTHORIZATION_PORT,
  PAYMENT_ORDER_PORT,
  PAYMENT_ORGANIZATION_BRANCH_PORT,
  type PaymentAuthorizationPort,
  type PaymentOrderPort,
  type PaymentOrganizationBranchPort,
} from '../ports/payment-supporting.ports.js';
import {
  PAYMENT_REPOSITORY_PORT,
  type PaymentRepository,
} from '../ports/payment.repository.port.js';
import {
  REFUND_REPOSITORY_PORT,
  type RefundRepository,
} from '../ports/refund.repository.port.js';
import type {
  AvailableGatewaysReadModel,
  MerchantAccountReadModel,
  PaymentReadModel,
  PaymentRoutingPolicyReadModel,
  RefundReadModel,
} from '../read-models/payment.read-models.js';
import { PaymentRoutingService } from '../services/payment-routing.service.js';

export class GetAvailablePaymentGatewaysQuery {
  constructor(
    readonly input: {
      readonly customerId: string;
      readonly orderId: string;
    },
  ) {}
}

@QueryHandler(GetAvailablePaymentGatewaysQuery)
export class GetAvailablePaymentGatewaysHandler
  implements
    IQueryHandler<GetAvailablePaymentGatewaysQuery, AvailableGatewaysReadModel>
{
  constructor(
    @Inject(PAYMENT_ORDER_PORT)
    private readonly orderPort: PaymentOrderPort,
    private readonly routingService: PaymentRoutingService,
  ) {}

  async execute(
    query: GetAvailablePaymentGatewaysQuery,
  ): Promise<AvailableGatewaysReadModel> {
    const order = await this.orderPort.findOrderPaymentSnapshot(
      query.input.orderId,
    );
    if (!order) {
      throw new PaymentOrderNotFoundError(query.input.orderId);
    }
    if (order.customerId !== query.input.customerId) {
      throw new PaymentAuthorizationDeniedError(
        'Customer does not own this order.',
      );
    }

    const effective = await this.routingService.resolveEffectiveRouting({
      organizationId: order.organizationId,
      branchId: order.branchId,
      currency: order.currency,
    });
    const list = this.routingService.listCustomerSelectableOptions(effective);

    return {
      orderId: order.orderId,
      organizationId: order.organizationId,
      branchId: order.branchId,
      ...list,
    };
  }
}

export class GetPaymentByIdQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly paymentId: string;
    },
  ) {}
}

@QueryHandler(GetPaymentByIdQuery)
export class GetPaymentByIdHandler
  implements IQueryHandler<GetPaymentByIdQuery, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
  ) {}

  async execute(query: GetPaymentByIdQuery): Promise<PaymentReadModel> {
    const payment = await this.paymentRepository.findById(
      query.input.paymentId,
    );
    if (!payment) {
      throw new PaymentNotFoundError(query.input.paymentId);
    }

    if (payment.customerId !== query.input.actorUserId) {
      const allowed = await this.authorizationPort.canReadBranchPayments(
        query.input.actorUserId,
        payment.organizationId,
        payment.branchId,
      );
      if (!allowed) {
        throw new PaymentAuthorizationDeniedError();
      }
    }

    return PaymentReadModelMapper.toPaymentReadModel(payment);
  }
}

export class GetPaymentByOrderIdQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly orderId: string;
    },
  ) {}
}

@QueryHandler(GetPaymentByOrderIdQuery)
export class GetPaymentByOrderIdHandler
  implements IQueryHandler<GetPaymentByOrderIdQuery, PaymentReadModel>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
  ) {}

  async execute(query: GetPaymentByOrderIdQuery): Promise<PaymentReadModel> {
    const payment =
      (await this.paymentRepository.findActiveByOrderId(query.input.orderId)) ??
      (await this.paymentRepository.findByOrderId(query.input.orderId));
    if (!payment) {
      throw new PaymentNotFoundError(`order:${query.input.orderId}`);
    }

    if (payment.customerId !== query.input.actorUserId) {
      const allowed = await this.authorizationPort.canReadBranchPayments(
        query.input.actorUserId,
        payment.organizationId,
        payment.branchId,
      );
      if (!allowed) {
        throw new PaymentAuthorizationDeniedError();
      }
    }

    return PaymentReadModelMapper.toPaymentReadModel(payment);
  }
}

export class ListPaymentsQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly branchId?: string;
      readonly status?: PaymentStatus;
      readonly orderId?: string;
      readonly page?: number;
      readonly pageSize?: number;
    },
  ) {}
}

@QueryHandler(ListPaymentsQuery)
export class ListPaymentsHandler
  implements IQueryHandler<ListPaymentsQuery, PaginatedResult<PaymentReadModel>>
{
  constructor(
    @Inject(PAYMENT_REPOSITORY_PORT)
    private readonly paymentRepository: PaymentRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: ListPaymentsQuery,
  ): Promise<PaginatedResult<PaymentReadModel>> {
    const allowed = query.input.branchId
      ? await this.authorizationPort.canReadBranchPayments(
          query.input.actorUserId,
          query.input.organizationId,
          query.input.branchId,
        )
      : await this.authorizationPort.canReadOrganizationPayments(
          query.input.actorUserId,
          query.input.organizationId,
        );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });
    const page = await this.paymentRepository.listPage({
      organizationId: query.input.organizationId,
      branchId: query.input.branchId,
      status: query.input.status,
      orderId: query.input.orderId,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    return this.paginationProvider.createPaginatedResult({
      items: page.items.map((p) => PaymentReadModelMapper.toPaymentReadModel(p)),
      totalItems: page.totalItems,
      pagination,
    });
  }
}

export class ListMerchantAccountsQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
    },
  ) {}
}

@QueryHandler(ListMerchantAccountsQuery)
export class ListMerchantAccountsHandler
  implements
    IQueryHandler<ListMerchantAccountsQuery, readonly MerchantAccountReadModel[]>
{
  constructor(
    @Inject(MERCHANT_ACCOUNT_REPOSITORY_PORT)
    private readonly merchantAccountRepository: MerchantAccountRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_SECRET_RESOLVER_PORT)
    private readonly secretResolver: PaymentSecretResolverPort,
  ) {}

  async execute(
    query: ListMerchantAccountsQuery,
  ): Promise<readonly MerchantAccountReadModel[]> {
    const allowed = await this.authorizationPort.canReadOrganizationPayments(
      query.input.actorUserId,
      query.input.organizationId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const accounts = await this.merchantAccountRepository.findByOrganization(
      query.input.organizationId,
    );
    return accounts.map((account) =>
      PaymentReadModelMapper.toMerchantAccountReadModel(
        account,
        this.secretResolver.hasCredential(account.credentialSecretRef.value, {
          organizationId: account.organizationId,
          credentialVersion: account.activeCredentialVersion,
        }),
      ),
    );
  }
}

export class GetRoutingPolicyQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly branchId?: string;
    },
  ) {}
}

@QueryHandler(GetRoutingPolicyQuery)
export class GetRoutingPolicyHandler
  implements IQueryHandler<GetRoutingPolicyQuery, PaymentRoutingPolicyReadModel>
{
  constructor(
    @Inject(PAYMENT_ROUTING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: PaymentRoutingPolicyRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    @Inject(PAYMENT_ORGANIZATION_BRANCH_PORT)
    private readonly orgBranchPort: PaymentOrganizationBranchPort,
  ) {}

  async execute(
    query: GetRoutingPolicyQuery,
  ): Promise<PaymentRoutingPolicyReadModel> {
    if (query.input.branchId) {
      const allowed = await this.authorizationPort.canReadBranchPayments(
        query.input.actorUserId,
        query.input.organizationId,
        query.input.branchId,
      );
      if (!allowed) {
        throw new PaymentAuthorizationDeniedError();
      }
      const branch = await this.orgBranchPort.findBranchById(
        query.input.branchId,
      );
      if (!branch || branch.organizationId !== query.input.organizationId) {
        throw new PaymentBranchNotFoundError(query.input.branchId);
      }

      const branchPolicy = await this.policyRepository.findBranchPolicy(
        query.input.organizationId,
        query.input.branchId,
      );
      if (branchPolicy) {
        return PaymentReadModelMapper.toRoutingPolicyReadModel(branchPolicy);
      }
    } else {
      const allowed = await this.authorizationPort.canReadOrganizationPayments(
        query.input.actorUserId,
        query.input.organizationId,
      );
      if (!allowed) {
        throw new PaymentAuthorizationDeniedError();
      }
    }

    const orgPolicy = await this.policyRepository.findOrganizationPolicy(
      query.input.organizationId,
    );
    if (!orgPolicy) {
      throw new PaymentRoutingPolicyNotFoundError(
        `organization "${query.input.organizationId}"`,
      );
    }
    return PaymentReadModelMapper.toRoutingPolicyReadModel(orgPolicy);
  }
}

export class GetRefundByIdQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly refundId: string;
    },
  ) {}
}

@QueryHandler(GetRefundByIdQuery)
export class GetRefundByIdHandler
  implements IQueryHandler<GetRefundByIdQuery, RefundReadModel>
{
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
  ) {}

  async execute(query: GetRefundByIdQuery): Promise<RefundReadModel> {
    const refund = await this.refundRepository.findById(query.input.refundId);
    if (!refund || refund.organizationId !== query.input.organizationId) {
      throw new RefundNotFoundError(query.input.refundId);
    }
    const allowed = await this.authorizationPort.canReadBranchPayments(
      query.input.actorUserId,
      refund.organizationId,
      refund.branchId,
    );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }
    return PaymentReadModelMapper.toRefundReadModel(refund);
  }
}

export class ListRefundsQuery {
  constructor(
    readonly input: {
      readonly actorUserId: string;
      readonly organizationId: string;
      readonly branchId?: string;
      readonly paymentId?: string;
      readonly orderId?: string;
      readonly status?: RefundStatus;
      readonly page?: number;
      readonly pageSize?: number;
    },
  ) {}
}

@QueryHandler(ListRefundsQuery)
export class ListRefundsHandler
  implements IQueryHandler<ListRefundsQuery, PaginatedResult<RefundReadModel>>
{
  constructor(
    @Inject(REFUND_REPOSITORY_PORT)
    private readonly refundRepository: RefundRepository,
    @Inject(PAYMENT_AUTHORIZATION_PORT)
    private readonly authorizationPort: PaymentAuthorizationPort,
    private readonly paginationProvider: PaginationProvider,
  ) {}

  async execute(
    query: ListRefundsQuery,
  ): Promise<PaginatedResult<RefundReadModel>> {
    const allowed = query.input.branchId
      ? await this.authorizationPort.canReadBranchPayments(
          query.input.actorUserId,
          query.input.organizationId,
          query.input.branchId,
        )
      : await this.authorizationPort.canReadOrganizationPayments(
          query.input.actorUserId,
          query.input.organizationId,
        );
    if (!allowed) {
      throw new PaymentAuthorizationDeniedError();
    }

    const pagination = this.paginationProvider.resolveOffsetPagination({
      page: query.input.page,
      pageSize: query.input.pageSize,
    });
    const page = await this.refundRepository.listPage({
      organizationId: query.input.organizationId,
      branchId: query.input.branchId,
      paymentId: query.input.paymentId,
      orderId: query.input.orderId,
      status: query.input.status,
      offset: pagination.offset,
      limit: pagination.pageSize,
    });

    return this.paginationProvider.createPaginatedResult({
      items: page.items.map((r) => PaymentReadModelMapper.toRefundReadModel(r)),
      totalItems: page.totalItems,
      pagination,
    });
  }
}
