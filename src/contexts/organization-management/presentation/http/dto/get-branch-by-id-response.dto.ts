import { ApiProperty } from '@nestjs/swagger';
import type { BranchReadModel } from '../../../application/read-models/branch.read-model.js';
import {
  BRANCH_STATUS,
  type BranchStatus,
} from '../../../domain/types/lifecycle-status.js';

export class GetBranchByIdResponseDto {
  @ApiProperty({ example: 'e200f3ae-4a3a-4692-a4a3-d45553d622c5' })
  readonly id: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  readonly organizationId: string;

  @ApiProperty({ example: 'شعبه ونک' })
  readonly nameFa: string;

  @ApiProperty({ example: 'Vanak Branch', nullable: true })
  readonly nameEn: string | null;

  @ApiProperty({ example: 'vanak' })
  readonly slug: string;

  @ApiProperty({
    enum: Object.values(BRANCH_STATUS),
    example: BRANCH_STATUS.ACTIVE,
  })
  readonly status: BranchStatus;

  @ApiProperty({ example: '+982188888888', nullable: true })
  readonly phoneNumber: string | null;

  @ApiProperty({ example: 'تهران، میدان ونک، خیابان ملاصدرا' })
  readonly addressFa: string;

  @ApiProperty({
    example: 'Mollasadra Street, Vanak Square, Tehran',
    nullable: true,
  })
  readonly addressEn: string | null;

  @ApiProperty({ example: 'تهران' })
  readonly cityFa: string;

  @ApiProperty({ example: 'Tehran', nullable: true })
  readonly cityEn: string | null;

  @ApiProperty({ example: '1998765432', nullable: true })
  readonly postalCode: string | null;

  @ApiProperty({ example: 'IR' })
  readonly countryCode: string;

  @ApiProperty({ example: 35.7575, nullable: true })
  readonly latitude: number | null;

  @ApiProperty({ example: 51.4106, nullable: true })
  readonly longitude: number | null;

  @ApiProperty({ example: 'Asia/Tehran' })
  readonly timeZoneId: string;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly updatedAt: Date;

  private constructor(model: BranchReadModel) {
    this.id = model.id;
    this.organizationId = model.organizationId;
    this.nameFa = model.nameFa;
    this.nameEn = model.nameEn;
    this.slug = model.slug;
    this.status = model.status;
    this.phoneNumber = model.phoneNumber;
    this.addressFa = model.addressFa;
    this.addressEn = model.addressEn;
    this.cityFa = model.cityFa;
    this.cityEn = model.cityEn;
    this.postalCode = model.postalCode;
    this.countryCode = model.countryCode;
    this.latitude = model.latitude;
    this.longitude = model.longitude;
    this.timeZoneId = model.timeZoneId;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(model: BranchReadModel): GetBranchByIdResponseDto {
    return new GetBranchByIdResponseDto(model);
  }
}
