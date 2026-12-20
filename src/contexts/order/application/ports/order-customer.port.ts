export const ORDER_CUSTOMER_PORT = Symbol('ORDER_CUSTOMER_PORT');

export type OrderCustomerAccountStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED';

export interface OrderCustomerIdentity {
  readonly id: string;
  readonly status: OrderCustomerAccountStatus;
  readonly displayName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
}

export interface OrderCustomerPort {
  findCustomerById(userId: string): Promise<OrderCustomerIdentity | null>;
}
