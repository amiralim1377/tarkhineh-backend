import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { WEEK_DAY, type WeekDay } from '../../../domain/types/week-day.js';

export class BranchWorkingPeriodDto {
  @ApiProperty({
    description: 'Opening minute of the day (0..1439).',
    example: 540,
  })
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @ApiProperty({
    description: 'Closing minute (1..1440 for same-day, 1..1439 for next-day).',
    example: 1380,
  })
  @IsInt()
  @Min(1)
  @Max(1440)
  endMinute!: number;

  @ApiPropertyOptional({
    description: 'Whether this working period ends on the following day.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  endsNextDay?: boolean;
}

export class BranchWorkingDayDto {
  @ApiProperty({
    description: 'Day of the week.',
    enum: Object.values(WEEK_DAY),
    example: WEEK_DAY.SATURDAY,
  })
  @IsIn(Object.values(WEEK_DAY))
  dayOfWeek!: WeekDay;

  @ApiProperty({
    description: 'Whether the branch is closed for the entire day.',
    example: false,
  })
  @IsBoolean()
  isClosed!: boolean;

  @ApiProperty({
    type: [BranchWorkingPeriodDto],
    description: 'Working periods for the day (must be empty when closed).',
  })
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => BranchWorkingPeriodDto)
  periods!: BranchWorkingPeriodDto[];
}

export class SetBranchWorkingHoursDto {
  @ApiProperty({
    type: [BranchWorkingDayDto],
    description: 'Working schedule entries by day of week.',
  })
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => BranchWorkingDayDto)
  days!: BranchWorkingDayDto[];
}
