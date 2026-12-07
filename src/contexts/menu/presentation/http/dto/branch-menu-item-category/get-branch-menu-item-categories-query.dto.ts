import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

import { OffsetPaginationQueryDto } from '../../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';

export class GetBranchMenuItemCategoriesQueryDto extends OffsetPaginationQueryDto {
  @ApiProperty({
    description:
      'Identifier of the branch menu category whose assigned menu items should be retrieved.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  branchMenuCategoryId!: string;
}
