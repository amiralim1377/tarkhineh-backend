import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class BranchMenuItemIdParamsDto {
  @ApiProperty({
    description: 'The Organization identifier.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  organizationId!: string;

  @ApiProperty({
    description: 'The Branch identifier.',
    example: '550e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID()
  branchId!: string;

  @ApiProperty({
    description: 'The Branch Menu Item assignment identifier.',
    example: '550e8400-e29b-41d4-a716-446655440002',
  })
  @IsUUID()
  branchMenuItemId!: string;
}
