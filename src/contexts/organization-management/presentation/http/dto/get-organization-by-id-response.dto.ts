import { ApiProperty } from '@nestjs/swagger';
import type { OrganizationReadModel } from '../../../application/read-models/organization.read-model.js';
import {
  ORGANIZATION_STATUS,
  type OrganizationStatus,
} from '../../../domain/types/lifecycle-status.js';

export class GetOrganizationByIdResponseDto {
  @ApiProperty({
    description: 'Organization unique identifier.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly id: string;

  @ApiProperty({
    description: 'Organization name.',
    example: 'ترخینه',
  })
  readonly name: string;

  @ApiProperty({
    description: 'Organization canonical slug.',
    example: 'tarkhineh',
  })
  readonly slug: string;

  @ApiProperty({
    description: 'User ID of the organization owner.',
    example: '60d032cc-9abe-4b70-a50b-fcc54f5a317e',
  })
  readonly ownerUserId: string;

  @ApiProperty({
    description: 'Organization lifecycle status.',
    enum: Object.values(ORGANIZATION_STATUS),
    example: ORGANIZATION_STATUS.ACTIVE,
  })
  readonly status: OrganizationStatus;

  @ApiProperty({
    description: 'Organization creation timestamp.',
    type: String,
    format: 'date-time',
  })
  readonly createdAt: Date;

  @ApiProperty({
    description: 'Organization last update timestamp.',
    type: String,
    format: 'date-time',
  })
  readonly updatedAt: Date;

  private constructor(model: OrganizationReadModel) {
    this.id = model.id;
    this.name = model.name;
    this.slug = model.slug;
    this.ownerUserId = model.ownerUserId;
    this.status = model.status;
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(model: OrganizationReadModel): GetOrganizationByIdResponseDto {
    return new GetOrganizationByIdResponseDto(model);
  }
}
