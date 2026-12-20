export interface MarkOrderReadyCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
}

export class MarkOrderReadyCommand {
  constructor(readonly input: MarkOrderReadyCommandInput) {}
}
