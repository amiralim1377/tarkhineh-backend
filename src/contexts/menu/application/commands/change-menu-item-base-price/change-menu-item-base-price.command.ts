import { Command } from '@nestjs/cqrs';

export interface ChangeMenuItemBasePriceCommandInput {
  readonly organizationId: string;
  readonly menuItemId: string;
  readonly basePriceInToman: number;
}

export class ChangeMenuItemBasePriceCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: ChangeMenuItemBasePriceCommandInput,
  ) {
    super();
  }
}
