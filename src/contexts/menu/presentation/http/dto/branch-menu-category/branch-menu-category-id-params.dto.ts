import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class BranchMenuCategoryIdParamsDto {
  @ApiProperty({
    description: 'The Organization identifier.',
  })
  @IsUUID()
  organizationId!: string;

  @ApiProperty({
    description: 'The Branch identifier.',
  })
  @IsUUID()
  branchId!: string;

  @ApiProperty({
    description: 'The Branch Menu Category identifier.',
  })
  @IsUUID()
  branchMenuCategoryId!: string;
}
