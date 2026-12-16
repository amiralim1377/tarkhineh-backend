import { Command } from '@nestjs/cqrs';
import type { BranchWorkingDayInput } from '../../../domain/value-objects/branch-working-day.vo.js';

export interface SetBranchWorkingHoursResult {
  readonly branchId: string;
}

export interface SetBranchWorkingHoursCommandInput {
  readonly days: readonly BranchWorkingDayInput[];
}

export class SetBranchWorkingHoursCommand extends Command<SetBranchWorkingHoursResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly branchId: string,
    public readonly input: SetBranchWorkingHoursCommandInput,
  ) {
    super();
  }
}
