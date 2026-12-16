import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { GetMembershipInvitationsResult } from '../../../application/queries/get-membership-invitations/get-membership-invitations.query.js';
import { MembershipInvitationReadResponseDto } from './membership-invitation-read-response.dto.js';

export class GetMembershipInvitationsResponseDto {
  @ApiProperty({
    type: [MembershipInvitationReadResponseDto],
  })
  readonly items: MembershipInvitationReadResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  private constructor(result: GetMembershipInvitationsResult) {
    this.items = result.items.map((item) =>
      MembershipInvitationReadResponseDto.from(item),
    );
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: GetMembershipInvitationsResult,
  ): GetMembershipInvitationsResponseDto {
    return new GetMembershipInvitationsResponseDto(result);
  }
}
