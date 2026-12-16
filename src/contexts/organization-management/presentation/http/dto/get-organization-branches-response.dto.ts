import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { GetOrganizationBranchesResult } from '../../../application/queries/get-organization-branches/get-organization-branches.query.js';
import { GetBranchByIdResponseDto } from './get-branch-by-id-response.dto.js';

export class GetOrganizationBranchesResponseDto {
  @ApiProperty({
    type: [GetBranchByIdResponseDto],
  })
  readonly items: GetBranchByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  private constructor(result: GetOrganizationBranchesResult) {
    this.items = result.items.map((item) =>
      GetBranchByIdResponseDto.from(item),
    );
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(
    result: GetOrganizationBranchesResult,
  ): GetOrganizationBranchesResponseDto {
    return new GetOrganizationBranchesResponseDto(result);
  }
}
