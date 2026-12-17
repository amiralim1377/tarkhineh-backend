export interface PromotionLifecycleCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly promotionId: string;
}

export class EnablePromotionCommand {
  constructor(readonly input: PromotionLifecycleCommandInput) {}
}
