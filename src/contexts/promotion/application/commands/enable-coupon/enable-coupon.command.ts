export interface CouponLifecycleCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly couponId: string;
}

export class EnableCouponCommand {
  constructor(readonly input: CouponLifecycleCommandInput) {}
}
