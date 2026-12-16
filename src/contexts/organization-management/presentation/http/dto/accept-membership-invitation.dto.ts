import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class AcceptMembershipInvitationDto {
  @ApiProperty({
    description: 'Raw membership invitation token received via email.',
    example: 'raw-invitation-token',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'token must not be empty.',
  })
  token!: string;
}
