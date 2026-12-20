export interface ConfirmOrderCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
}

export class ConfirmOrderCommand {
  constructor(readonly input: ConfirmOrderCommandInput) {}
}
