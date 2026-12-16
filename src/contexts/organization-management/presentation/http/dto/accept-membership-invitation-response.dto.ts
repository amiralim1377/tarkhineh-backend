import { ApiProperty } from '@nestjs/swagger';
import type { AcceptMembershipInvitationResult } from '../../../application/commands/accept-membership-invitation/accept-membership-invitation.command.js';

export class AcceptMembershipInvitationResponseDto {
  @ApiProperty({ example: 'organization-123' })
  readonly organizationId: string;

  @ApiProperty({ example: 'branch-123', nullable: true })
  readonly branchId: string | null;

  @ApiProperty({ example: 'org-membership-123' })
  readonly organizationMembershipId: string;

  @ApiProperty({ example: 'branch-membership-123', nullable: true })
  readonly branchMembershipId: string | null;

  private constructor(result: AcceptMembershipInvitationResult) {
    this.organizationId = result.organizationId;
    this.branchId = result.branchId;
    this.organizationMembershipId = result.organizationMembershipId;
    this.branchMembershipId = result.branchMembershipId;
  }

  static from(
    result: AcceptMembershipInvitationResult,
  ): AcceptMembershipInvitationResponseDto {
    return new AcceptMembershipInvitationResponseDto(result);
  }
}
