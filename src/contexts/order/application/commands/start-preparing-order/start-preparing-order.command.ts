export interface StartPreparingOrderCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
}

export class StartPreparingOrderCommand {
  constructor(readonly input: StartPreparingOrderCommandInput) {}
}
