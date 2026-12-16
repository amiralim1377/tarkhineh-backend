import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  MEMBERSHIP_INVITATION_SCOPE,
  type MembershipInvitationScope,
} from '../../../domain/types/membership-invitation-scope.js';
import {
  MEMBERSHIP_INVITATION_STATUS,
  type MembershipInvitationStatus,
} from '../../../domain/types/membership-invitation-status.js';

export class GetMembershipInvitationsQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter invitations by branch ID.',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional({
    description: 'Filter invitations by scope.',
    enum: Object.values(MEMBERSHIP_INVITATION_SCOPE),
  })
  @IsOptional()
  @IsIn(Object.values(MEMBERSHIP_INVITATION_SCOPE))
  scope?: MembershipInvitationScope;

  @ApiPropertyOptional({
    description: 'Filter invitations by status.',
    enum: Object.values(MEMBERSHIP_INVITATION_STATUS),
  })
  @IsOptional()
  @IsIn(Object.values(MEMBERSHIP_INVITATION_STATUS))
  status?: MembershipInvitationStatus;
}
