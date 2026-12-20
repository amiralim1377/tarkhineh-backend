export interface CancelOrderByCustomerCommandInput {
  readonly customerId: string;
  readonly orderId: string;
  readonly reason: string;
}

export class CancelOrderByCustomerCommand {
  constructor(readonly input: CancelOrderByCustomerCommandInput) {}
}
