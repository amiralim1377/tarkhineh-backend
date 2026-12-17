import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class OrganizationParamsDto {
  @ApiProperty({
    description: 'The Organization identifier.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  organizationId!: string;
}

export class BranchScopeParamsDto extends OrganizationParamsDto {
  @ApiProperty({
    description: 'The Branch identifier.',
    example: '550e8400-e29b-41d4-a716-446655440001',
  })
  @IsUUID()
  branchId!: string;
}

export class CampaignParamsDto extends OrganizationParamsDto {
  @ApiProperty({
    description: 'The Campaign identifier.',
    example: '550e8400-e29b-41d4-a716-446655440010',
  })
  @IsUUID()
  campaignId!: string;
}

export class BranchCampaignParamsDto extends BranchScopeParamsDto {
  @ApiProperty({
    description: 'The Campaign identifier.',
    example: '550e8400-e29b-41d4-a716-446655440010',
  })
  @IsUUID()
  campaignId!: string;
}

export class PromotionParamsDto extends OrganizationParamsDto {
  @ApiProperty({
    description: 'The Promotion identifier.',
    example: '550e8400-e29b-41d4-a716-446655440020',
  })
  @IsUUID()
  promotionId!: string;
}

export class BranchPromotionParamsDto extends BranchScopeParamsDto {
  @ApiProperty({
    description: 'The Promotion identifier.',
    example: '550e8400-e29b-41d4-a716-446655440020',
  })
  @IsUUID()
  promotionId!: string;
}

export class CampaignPromotionParamsDto extends CampaignParamsDto {
  @ApiProperty({
    description: 'The Promotion identifier.',
    example: '550e8400-e29b-41d4-a716-446655440020',
  })
  @IsUUID()
  promotionId!: string;
}

export class CouponParamsDto extends OrganizationParamsDto {
  @ApiProperty({
    description: 'The Coupon identifier.',
    example: '550e8400-e29b-41d4-a716-446655440030',
  })
  @IsUUID()
  couponId!: string;
}

export class BranchCouponParamsDto extends BranchScopeParamsDto {
  @ApiProperty({
    description: 'The Coupon identifier.',
    example: '550e8400-e29b-41d4-a716-446655440030',
  })
  @IsUUID()
  couponId!: string;
}
