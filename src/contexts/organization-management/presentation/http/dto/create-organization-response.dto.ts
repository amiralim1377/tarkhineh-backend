import { ApiProperty } from '@nestjs/swagger';
import type { CreateOrganizationResult } from '../../../application/commands/create-organization/create-organization.command.js';

export class CreateOrganizationResponseDto {
  @ApiProperty({
    description: 'Identifier of the newly created Organization.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly organizationId: string;

  private constructor(result: CreateOrganizationResult) {
    this.organizationId = result.organizationId;
  }

  static from(result: CreateOrganizationResult): CreateOrganizationResponseDto {
    return new CreateOrganizationResponseDto(result);
  }
}
