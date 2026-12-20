import type { OrderFulfillmentType } from '../../domain/types/order-fulfillment-type.type.js';
import type { OrderStatus } from '../../domain/types/order-status.type.js';
import type { OrderSummaryReadModel } from '../read-models/order.read-model.js';

export const ORDER_READ_REPOSITORY_PORT = Symbol(
  'ORDER_READ_REPOSITORY_PORT',
);

export interface OrderReadPage {
  readonly items: readonly OrderSummaryReadModel[];
  readonly totalItems: number;
}

export interface FindCustomerOrdersPageInput {
  readonly customerId: string;
  readonly status?: OrderStatus;
  readonly fulfillmentType?: OrderFulfillmentType;
  readonly branchId?: string;
  readonly offset: number;
  readonly limit: number;
}

export interface FindOrganizationOrdersPageInput {
  readonly organizationId: string;
  readonly branchId?: string;
  readonly status?: OrderStatus;
  readonly fulfillmentType?: OrderFulfillmentType;
  readonly offset: number;
  readonly limit: number;
}

export interface FindBranchOrdersPageInput {
  readonly organizationId: string;
  readonly branchId: string;
  readonly status?: OrderStatus;
  readonly fulfillmentType?: OrderFulfillmentType;
  readonly offset: number;
  readonly limit: number;
}

export interface OrderReadRepository {
  findCustomerOrdersPage(
    input: FindCustomerOrdersPageInput,
  ): Promise<OrderReadPage>;

  findOrganizationOrdersPage(
    input: FindOrganizationOrdersPageInput,
  ): Promise<OrderReadPage>;

  findBranchOrdersPage(
    input: FindBranchOrdersPageInput,
  ): Promise<OrderReadPage>;
}
