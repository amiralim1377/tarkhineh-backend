export interface GetBranchOrderByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
}

export class GetBranchOrderByIdQuery {
  constructor(readonly input: GetBranchOrderByIdQueryInput) {}
}
