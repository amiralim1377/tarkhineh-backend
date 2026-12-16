import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../../../../shared/presentation/http/dto/pagination-response.dto.js';
import type { GetMyOrganizationsResult } from '../../../application/queries/get-my-organizations/get-my-organizations.query.js';
import { GetOrganizationByIdResponseDto } from './get-organization-by-id-response.dto.js';

export class GetMyOrganizationsResponseDto {
  @ApiProperty({
    type: [GetOrganizationByIdResponseDto],
  })
  readonly items: GetOrganizationByIdResponseDto[];

  @ApiProperty({
    type: PaginationResponseDto,
  })
  readonly pagination: PaginationResponseDto;

  private constructor(result: GetMyOrganizationsResult) {
    this.items = result.items.map((item) =>
      GetOrganizationByIdResponseDto.from(item),
    );
    this.pagination = new PaginationResponseDto(result.pagination);
  }

  static from(result: GetMyOrganizationsResult): GetMyOrganizationsResponseDto {
    return new GetMyOrganizationsResponseDto(result);
  }
}
