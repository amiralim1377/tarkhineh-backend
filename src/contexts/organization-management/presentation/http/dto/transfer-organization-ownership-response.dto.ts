import { ApiProperty } from '@nestjs/swagger';
import type { TransferOrganizationOwnershipResult } from '../../../application/commands/transfer-organization-ownership/transfer-organization-ownership.command.js';

export class TransferOrganizationOwnershipResponseDto {
  @ApiProperty({
    description: 'Identifier of the Organization.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly organizationId: string;

  @ApiProperty({
    description: 'User ID of the current Organization owner.',
    example: '60d032cc-9abe-4b70-a50b-fcc54f5a317e',
  })
  readonly ownerUserId: string;

  private constructor(result: TransferOrganizationOwnershipResult) {
    this.organizationId = result.organizationId;
    this.ownerUserId = result.ownerUserId;
  }

  static from(
    result: TransferOrganizationOwnershipResult,
  ): TransferOrganizationOwnershipResponseDto {
    return new TransferOrganizationOwnershipResponseDto(result);
  }
}
