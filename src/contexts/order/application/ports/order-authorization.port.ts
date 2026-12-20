export const ORDER_AUTHORIZATION_PORT = Symbol('ORDER_AUTHORIZATION_PORT');

export interface OrderOrganizationAuthorizationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
}

export interface OrderBranchAuthorizationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
}

export interface OrderAuthorizationPort {
  canReadOrganizationOrders(
    input: OrderOrganizationAuthorizationInput,
  ): Promise<boolean>;

  canReadBranchOrders(input: OrderBranchAuthorizationInput): Promise<boolean>;

  canManageBranchOrders(input: OrderBranchAuthorizationInput): Promise<boolean>;
}
