import { ApiProperty } from '@nestjs/swagger';
import type { BranchMembershipReadModel } from '../../../application/read-models/branch-membership.read-model.js';
import {
  MEMBERSHIP_STATUS,
  type MembershipStatus,
} from '../../../domain/types/lifecycle-status.js';
import { OrganizationMemberUserResponseDto } from './get-organization-member-by-id-response.dto.js';

export class GetBranchMemberByIdResponseDto {
  @ApiProperty({ example: 'branch-membership-123' })
  readonly id: string;

  @ApiProperty({ example: 'organization-123' })
  readonly organizationId: string;

  @ApiProperty({ example: 'branch-123' })
  readonly branchId: string;

  @ApiProperty({ example: 'org-membership-123' })
  readonly organizationMembershipId: string;

  @ApiProperty({ example: 'user-123' })
  readonly userId: string;

  @ApiProperty({
    enum: Object.values(MEMBERSHIP_STATUS),
    example: MEMBERSHIP_STATUS.ACTIVE,
  })
  readonly status: MembershipStatus;

  @ApiProperty({
    enum: Object.values(MEMBERSHIP_STATUS),
    example: MEMBERSHIP_STATUS.ACTIVE,
  })
  readonly organizationMembershipStatus: MembershipStatus;

  @ApiProperty({ type: OrganizationMemberUserResponseDto })
  readonly user: OrganizationMemberUserResponseDto;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly updatedAt: Date;

  private constructor(model: BranchMembershipReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.branchId = model.branchId;
    this.organizationMembershipId = model.organizationMembershipId;
    this.userId = model.userId;
    this.status = model.status;
    this.organizationMembershipStatus = model.organizationMembershipStatus;
    this.user = new OrganizationMemberUserResponseDto(model.user);
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(
    model: BranchMembershipReadModel,
  ): GetBranchMemberByIdResponseDto {
    return new GetBranchMemberByIdResponseDto(model);
  }
}
