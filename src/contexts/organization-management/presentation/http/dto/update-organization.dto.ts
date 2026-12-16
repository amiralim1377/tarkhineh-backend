import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class UpdateOrganizationDto {
  @ApiProperty({
    description: 'Updated organization name.',
    example: 'رستوران‌های ترخینه',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, {
    message: 'name must not be empty.',
  })
  name!: string;
}
