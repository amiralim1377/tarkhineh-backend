import { ApiProperty } from '@nestjs/swagger';
import type {
  BranchWorkingDayReadModel,
  BranchWorkingHoursReadModel,
  BranchWorkingPeriodReadModel,
} from '../../../application/read-models/branch-working-hours.read-model.js';
import { WEEK_DAY, type WeekDay } from '../../../domain/types/week-day.js';

export class BranchWorkingPeriodResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  readonly id: string;

  @ApiProperty({ example: 540 })
  readonly startMinute: number;

  @ApiProperty({ example: 1380 })
  readonly endMinute: number;

  @ApiProperty({ example: false })
  readonly endsNextDay: boolean;

  private constructor(model: BranchWorkingPeriodReadModel) {
    this.id = model.id;
    this.startMinute = model.startMinute;
    this.endMinute = model.endMinute;
    this.endsNextDay = model.endsNextDay;
  }

  static from(
    model: BranchWorkingPeriodReadModel,
  ): BranchWorkingPeriodResponseDto {
    return new BranchWorkingPeriodResponseDto(model);
  }
}

export class BranchWorkingDayResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  readonly id: string;

  @ApiProperty({ enum: Object.values(WEEK_DAY), example: WEEK_DAY.SATURDAY })
  readonly dayOfWeek: WeekDay;

  @ApiProperty({ example: false })
  readonly isClosed: boolean;

  @ApiProperty({ type: [BranchWorkingPeriodResponseDto] })
  readonly periods: BranchWorkingPeriodResponseDto[];

  @ApiProperty({ type: String, format: 'date-time' })
  readonly createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly updatedAt: Date;

  private constructor(model: BranchWorkingDayReadModel) {
    this.id = model.id;
    this.dayOfWeek = model.dayOfWeek;
    this.isClosed = model.isClosed;
    this.periods = model.periods.map((period) =>
      BranchWorkingPeriodResponseDto.from(period),
    );
    this.createdAt = model.createdAt;
    this.updatedAt = model.updatedAt;
  }

  static from(model: BranchWorkingDayReadModel): BranchWorkingDayResponseDto {
    return new BranchWorkingDayResponseDto(model);
  }
}

export class GetBranchWorkingHoursResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  readonly organizationId: string;

  @ApiProperty({ example: 'e200f3ae-4a3a-4692-a4a3-d45553d622c5' })
  readonly branchId: string;

  @ApiProperty({ type: [BranchWorkingDayResponseDto] })
  readonly days: BranchWorkingDayResponseDto[];

  private constructor(model: BranchWorkingHoursReadModel) {
    this.organizationId = model.organizationId;
    this.branchId = model.branchId;
    this.days = model.days.map((day) => BranchWorkingDayResponseDto.from(day));
  }

  static from(
    model: BranchWorkingHoursReadModel,
  ): GetBranchWorkingHoursResponseDto {
    return new GetBranchWorkingHoursResponseDto(model);
  }
}
