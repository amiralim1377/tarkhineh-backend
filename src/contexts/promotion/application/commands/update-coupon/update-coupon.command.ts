export interface UpdateCouponCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly couponId: string;
  readonly startsAt?: Date | null;
  readonly endsAt?: Date | null;
  readonly maxTotalUses?: number | null;
  readonly maxUsesPerCustomer?: number | null;
}

export class UpdateCouponCommand {
  constructor(readonly input: UpdateCouponCommandInput) {}
}
