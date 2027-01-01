import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { OffsetPaginationQueryDto } from '../../../../../shared/presentation/http/dto/offset-pagination-query.dto.js';
import {
  ORDER_FULFILLMENT_TYPE,
  type OrderFulfillmentType,
} from '../../../domain/types/order-fulfillment-type.type.js';
import {
  ORDER_STATUS,
  type OrderStatus,
} from '../../../domain/types/order-status.type.js';

export class OrderDeliveryAddressRequestDto {
  @ApiProperty({ maxLength: 500, example: 'Valiasr St, No. 124' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  readonly addressLine!: string;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, example: 'Tehran' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly city?: string | null;

  @ApiPropertyOptional({
    maxLength: 32,
    nullable: true,
    example: '1511912345',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  readonly postalCode?: string | null;

  @ApiPropertyOptional({ maxLength: 64, nullable: true, example: 'Unit 4' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  readonly unit?: string | null;

  @ApiPropertyOptional({
    maxLength: 500,
    nullable: true,
    example: 'Ring buzzer 4',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  readonly deliveryNotes?: string | null;
}

export class PlaceOrderRequestDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Optional cart UUID. Defaults to the authenticated customer active cart.',
  })
  @IsOptional()
  @IsUUID()
  readonly cartId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Optional branch guard asserted against the checked-out cart branch.',
  })
  @IsOptional()
  @IsUUID()
  readonly branchId?: string;

  @ApiProperty({ enum: ORDER_FULFILLMENT_TYPE })
  @IsEnum(ORDER_FULFILLMENT_TYPE)
  readonly fulfillmentType!: OrderFulfillmentType;

  @ApiPropertyOptional({ type: OrderDeliveryAddressRequestDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => OrderDeliveryAddressRequestDto)
  readonly deliveryAddress?: OrderDeliveryAddressRequestDto | null;

  @ApiPropertyOptional({ maxLength: 32, nullable: true, example: 'T-08' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  readonly tableNumber?: string | null;

  @ApiPropertyOptional({ maxLength: 500, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  readonly customerNote?: string | null;

  @ApiPropertyOptional({ maxLength: 150, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  readonly contactName?: string | null;

  @ApiPropertyOptional({
    maxLength: 20,
    nullable: true,
    example: '+989121234567',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  readonly contactPhone?: string | null;

  @ApiPropertyOptional({
    type: [String],
    maxItems: 10,
    example: ['WELCOME10'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(64, { each: true })
  readonly couponCodes?: string[];

  @ApiPropertyOptional({
    description:
      'Optional expected final payable total in integer Toman displayed before checkout; returns 409 CONFLICT if server repricing differs.',
    example: 190750,
    minimum: 0,
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  readonly expectedFinalTotalInToman?: number | null;
}

import {
  STAFF_ORDER_CANCELLATION_CATEGORIES,
  type StaffOrderCancellationCategory,
} from '../../../domain/types/order-cancellation-category.type.js';

export class CancelOrderRequestDto {
  @ApiProperty({ maxLength: 500, example: 'Changed my mind' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  readonly reason!: string;
}

export class CancelStaffOrderRequestDto extends CancelOrderRequestDto {
  @ApiPropertyOptional({
    enum: STAFF_ORDER_CANCELLATION_CATEGORIES,
    description:
      'Optional staff cancellation category (BRANCH_REJECTED, OPERATIONAL_FAILURE, or CUSTOMER_REQUESTED). Omit defaults to OPERATIONAL_FAILURE rather than misclassifying generic cancellations as branch rejections.',
  })
  @IsOptional()
  @IsEnum(STAFF_ORDER_CANCELLATION_CATEGORIES)
  readonly category?: StaffOrderCancellationCategory;
}

export class ListBranchOrdersQueryDto extends OffsetPaginationQueryDto {
  @ApiPropertyOptional({ enum: ORDER_STATUS })
  @IsOptional()
  @IsEnum(ORDER_STATUS)
  readonly status?: OrderStatus;

  @ApiPropertyOptional({ enum: ORDER_FULFILLMENT_TYPE })
  @IsOptional()
  @IsEnum(ORDER_FULFILLMENT_TYPE)
  readonly fulfillmentType?: OrderFulfillmentType;
}

export class ListCustomerOrdersQueryDto extends ListBranchOrdersQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly branchId?: string;
}

export class ListOrganizationOrdersQueryDto extends ListBranchOrdersQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly branchId?: string;
}
