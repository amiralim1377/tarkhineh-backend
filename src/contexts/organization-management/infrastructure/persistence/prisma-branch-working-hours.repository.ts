import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { normalizePrismaError } from '../../../../prisma/errors/prisma-error-translator.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { BranchNotFoundError } from '../../application/errors/branch-not-found.error.js';
import type { BranchWorkingHoursPort } from '../../application/ports/branch-working-hours.port.js';
import type { BranchWorkingHoursReadModel } from '../../application/read-models/branch-working-hours.read-model.js';
import { WEEK_DAYS_ORDER, type WeekDay } from '../../domain/types/week-day.js';
import type { BranchWorkingSchedule } from '../../domain/value-objects/branch-working-schedule.vo.js';

@Injectable()
export class PrismaBranchWorkingHoursRepository implements BranchWorkingHoursPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByBranchId(
    organizationId: string,
    branchId: string,
  ): Promise<BranchWorkingHoursReadModel | null> {
    try {
      const branch = await this.prisma.branch.findUnique({
        where: {
          id_organizationId: {
            id: branchId,
            organizationId,
          },
        },
        select: {
          id: true,
        },
      });

      if (!branch) {
        return null;
      }

      const days = await this.prisma.branchWorkingDay.findMany({
        where: {
          branchId,
        },
        select: {
          id: true,
          dayOfWeek: true,
          isClosed: true,
          createdAt: true,
          updatedAt: true,
          periods: {
            select: {
              id: true,
              startMinute: true,
              endMinute: true,
              endsNextDay: true,
            },
            orderBy: {
              startMinute: 'asc',
            },
          },
        },
      });

      const orderMap = new Map<WeekDay, number>(
        WEEK_DAYS_ORDER.map((day, index) => [day, index]),
      );

      const sortedDays = [...days].sort(
        (a, b) =>
          (orderMap.get(a.dayOfWeek as WeekDay) ?? Number.MAX_SAFE_INTEGER) -
          (orderMap.get(b.dayOfWeek as WeekDay) ?? Number.MAX_SAFE_INTEGER),
      );

      return {
        organizationId,
        branchId,
        days: sortedDays.map((day) => ({
          id: day.id,
          dayOfWeek: day.dayOfWeek as WeekDay,
          isClosed: day.isClosed,
          periods: day.periods,
          createdAt: day.createdAt,
          updatedAt: day.updatedAt,
        })),
      };
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }

  async replaceSchedule(
    organizationId: string,
    branchId: string,
    schedule: BranchWorkingSchedule,
  ): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const branch = await tx.branch.findUnique({
          where: {
            id_organizationId: {
              id: branchId,
              organizationId,
            },
          },
          select: {
            id: true,
          },
        });

        if (!branch) {
          throw new BranchNotFoundError(organizationId, branchId);
        }

        await tx.branchWorkingDay.deleteMany({
          where: {
            branchId,
          },
        });

        for (const day of schedule.days) {
          await tx.branchWorkingDay.create({
            data: {
              id: new UniqueId().getValue(),
              branchId,
              dayOfWeek: day.dayOfWeek,
              isClosed: day.isClosed,
              periods: {
                create: day.periods.map((period) => ({
                  id: new UniqueId().getValue(),
                  startMinute: period.startMinute,
                  endMinute: period.endMinute,
                  endsNextDay: period.endsNextDay,
                })),
              },
            },
          });
        }
      });
    } catch (error: unknown) {
      throw normalizePrismaError(error);
    }
  }
}
