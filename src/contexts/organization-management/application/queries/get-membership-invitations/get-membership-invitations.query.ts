import { Query } from '@nestjs/cqrs';
import type {
  OffsetPaginationInput,
  PaginatedResult,
} from '../../../../../shared/application/pagination/contracts/pagination.contract.js';
import type { MembershipInvitationScope } from '../../../domain/types/membership-invitation-scope.js';
import type { MembershipInvitationStatus } from '../../../domain/types/membership-invitation-status.js';
import type { MembershipInvitationReadModel } from '../../read-models/membership-invitation.read-model.js';

export interface GetMembershipInvitationsQueryInput extends OffsetPaginationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId?: string;
  readonly scope?: MembershipInvitationScope;
  readonly status?: MembershipInvitationStatus;
}

export type GetMembershipInvitationsResult =
  PaginatedResult<MembershipInvitationReadModel>;

export class GetMembershipInvitationsQuery extends Query<GetMembershipInvitationsResult> {
  constructor(public readonly input: GetMembershipInvitationsQueryInput) {
    super();
  }
}
