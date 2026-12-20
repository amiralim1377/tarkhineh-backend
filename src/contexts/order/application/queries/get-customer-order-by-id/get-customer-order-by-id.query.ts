export interface GetCustomerOrderByIdQueryInput {
  readonly customerId: string;
  readonly orderId: string;
}

export class GetCustomerOrderByIdQuery {
  constructor(readonly input: GetCustomerOrderByIdQueryInput) {}
}
