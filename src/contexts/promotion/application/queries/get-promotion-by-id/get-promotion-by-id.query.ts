export interface GetPromotionByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly promotionId: string;
}

export class GetPromotionByIdQuery {
  constructor(readonly input: GetPromotionByIdQueryInput) {}
}
