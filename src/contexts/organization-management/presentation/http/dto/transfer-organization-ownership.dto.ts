import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class TransferOrganizationOwnershipDto {
  @ApiProperty({
    description: 'User ID of the active organization member receiving ownership.',
    example: '60d032cc-9abe-4b70-a50b-fcc54f5a317e',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'newOwnerUserId must not be empty.',
  })
  newOwnerUserId!: string;
}
