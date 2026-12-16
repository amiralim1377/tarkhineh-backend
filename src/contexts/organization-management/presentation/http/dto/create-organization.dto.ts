import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class CreateOrganizationDto {
  @ApiProperty({
    description: 'Display name of the organization.',
    example: 'ترخینه',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'name must not be empty.',
  })
  name!: string;

  @ApiProperty({
    description: 'Globally unique URL-friendly slug for the organization.',
    example: 'tarkhineh',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'slug must not be empty.',
  })
  slug!: string;
}
