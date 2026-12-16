import { ApiProperty } from '@nestjs/swagger';

export class OrganizationIdResponseDto {
  @ApiProperty({
    description: 'Identifier of the Organization.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  readonly organizationId: string;

  private constructor(organizationId: string) {
    this.organizationId = organizationId;
  }

  static from(result: {
    readonly organizationId: string;
  }): OrganizationIdResponseDto {
    return new OrganizationIdResponseDto(result.organizationId);
  }
}
