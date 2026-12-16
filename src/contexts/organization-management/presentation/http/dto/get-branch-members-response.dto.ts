import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { GetBranchMembersResult } from '../../../application/queries/get-branch-members/get-branch-members.query.js';
import { GetBranchMemberByIdResponseDto } from './get-branch-member-by-id-response.dto.js';

export class GetBranchMembersResponseDto {
  @ApiProperty({
    type: [GetBranchMemberByIdResponseDto],
  })
  readonly items: GetBranchMemberByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  private constructor(result: GetBranchMembersResult) {
    this.items = result.items.map((item) =>
      GetBranchMemberByIdResponseDto.from(item),
    );
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(result: GetBranchMembersResult): GetBranchMembersResponseDto {
    return new GetBranchMembersResponseDto(result);
  }
}
