import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class PriceQuoteIdParamsDto {
  @ApiProperty({
    description: 'The Price Quote identifier.',
    example: '550e8400-e29b-41d4-a716-446655440002',
  })
  @IsUUID()
  quoteId!: string;
}
