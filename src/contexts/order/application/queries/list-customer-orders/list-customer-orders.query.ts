import type { OrderFulfillmentType } from '../../../domain/types/order-fulfillment-type.type.js';
import type { OrderStatus } from '../../../domain/types/order-status.type.js';

export interface ListCustomerOrdersQueryInput {
  readonly customerId: string;
  readonly branchId?: string;
  readonly status?: OrderStatus;
  readonly fulfillmentType?: OrderFulfillmentType;
  readonly page?: number;
  readonly pageSize?: number;
}

export class ListCustomerOrdersQuery {
  constructor(readonly input: ListCustomerOrdersQueryInput) {}
}
