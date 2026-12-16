import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { GetOrganizationMembersResult } from '../../../application/queries/get-organization-members/get-organization-members.query.js';
import { GetOrganizationMemberByIdResponseDto } from './get-organization-member-by-id-response.dto.js';

export class GetOrganizationMembersResponseDto {
  @ApiProperty({
    type: [GetOrganizationMemberByIdResponseDto],
  })
  readonly items: GetOrganizationMemberByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  private constructor(result: GetOrganizationMembersResult) {
    this.items = result.items.map((item) =>
      GetOrganizationMemberByIdResponseDto.from(item),
    );
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: GetOrganizationMembersResult,
  ): GetOrganizationMembersResponseDto {
    return new GetOrganizationMembersResponseDto(result);
  }
}
