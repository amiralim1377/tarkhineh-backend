export interface CompleteOrderCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
}

export class CompleteOrderCommand {
  constructor(readonly input: CompleteOrderCommandInput) {}
}
