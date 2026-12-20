import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class OrderIdParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly orderId!: string;
}

export class OrganizationOrderParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly organizationId!: string;
}

export class BranchOrdersParamsDto extends OrganizationOrderParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly branchId!: string;
}

export class BranchOrderItemParamsDto extends BranchOrdersParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly orderId!: string;
}
