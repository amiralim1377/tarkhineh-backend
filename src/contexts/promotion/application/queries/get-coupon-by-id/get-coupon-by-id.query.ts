export interface GetCouponByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly couponId: string;
}

export class GetCouponByIdQuery {
  constructor(readonly input: GetCouponByIdQueryInput) {}
}
