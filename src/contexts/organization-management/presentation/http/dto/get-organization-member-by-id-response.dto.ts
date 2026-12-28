import { ApiProperty } from '@nestjs/swagger';
import type { OrganizationMembershipReadModel } from '../../../application/read-models/organization-membership.read-model.js';
import {
  MEMBERSHIP_STATUS,
  type MembershipStatus,
} from '../../../domain/types/lifecycle-status.js';

export class OrganizationMemberUserResponseDto {
  @ApiProperty({ example: 'member@example.com', nullable: true })
  readonly email: string | null;

  @ApiProperty({ example: 'Ali Rezaei', nullable: true })
  readonly displayName: string | null;

  constructor(user: OrganizationMembershipReadModel['user']) {
    this.email = user.email;
    this.displayName = user.displayName;
  }
}

export class GetOrganizationMemberByIdResponseDto {
  @ApiProperty({ example: 'membership-123' })
  readonly id: string;

  @ApiProperty({ example: 'organization-123' })
  readonly organizationId: string;

  @ApiProperty({ example: 'user-123' })
  readonly userId: string;

  @ApiProperty({
    enum: Object.values(MEMBERSHIP_STATUS),
    example: MEMBERSHIP_STATUS.ACTIVE,
  })
  readonly status: MembershipStatus;

  @ApiProperty({ type: OrganizationMemberUserResponseDto })
  readonly user: OrganizationMemberUserResponseDto;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly updatedAt: Date;

  private constructor(model: OrganizationMembershipReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.userId = model.userId;
    this.status = model.status;
    this.user = new OrganizationMemberUserResponseDto(model.user);
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(
    model: OrganizationMembershipReadModel,
  ): GetOrganizationMemberByIdResponseDto {
    return new GetOrganizationMemberByIdResponseDto(model);
  }
}
