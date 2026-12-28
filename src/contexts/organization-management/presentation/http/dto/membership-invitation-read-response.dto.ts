import { ApiProperty } from '@nestjs/swagger';
import type { MembershipInvitationReadModel } from '../../../application/read-models/membership-invitation.read-model.js';
import {
  MEMBERSHIP_INVITATION_SCOPE,
  type MembershipInvitationScope,
} from '../../../domain/types/membership-invitation-scope.js';
import {
  MEMBERSHIP_INVITATION_STATUS,
  type MembershipInvitationStatus,
} from '../../../domain/types/membership-invitation-status.js';

export class MembershipInvitationReadResponseDto {
  @ApiProperty({ example: 'invitation-123' })
  readonly id: string;

  @ApiProperty({ example: 'organization-123' })
  readonly organizationId: string;

  @ApiProperty({ example: 'branch-123', nullable: true })
  readonly branchId: string | null;

  @ApiProperty({ example: 'employee@example.com' })
  readonly email: string;

  @ApiProperty({ example: 'inviter-123' })
  readonly inviterUserId: string;

  @ApiProperty({
    enum: Object.values(MEMBERSHIP_INVITATION_SCOPE),
    example: MEMBERSHIP_INVITATION_SCOPE.ORGANIZATION,
  })
  readonly scope: MembershipInvitationScope;

  @ApiProperty({
    enum: Object.values(MEMBERSHIP_INVITATION_STATUS),
    example: MEMBERSHIP_INVITATION_STATUS.PENDING,
  })
  readonly status: MembershipInvitationStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly expiresAt: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readonly acceptedAt: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly updatedAt: Date;

  private constructor(model: MembershipInvitationReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.branchId = model.branchId;
    this.email = model.email;
    this.inviterUserId = model.inviterUserId;
    this.scope = model.scope;
    this.status = model.status;
    this.expiresAt = model.expiresAt;
    this.acceptedAt = model.acceptedAt;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(
    model: MembershipInvitationReadModel,
  ): MembershipInvitationReadResponseDto {
    return new MembershipInvitationReadResponseDto(model);
  }
}
