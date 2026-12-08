import { Command } from '@nestjs/cqrs';

export interface UpdateMenuItemCommandInput {
  readonly organizationId: string;
  readonly menuItemId: string;
  readonly nameFa?: string;
  readonly nameEn?: string | null;
  readonly descriptionFa?: string | null;
  readonly descriptionEn?: string | null;
  readonly imageId?: string | null;
}

export class UpdateMenuItemCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: UpdateMenuItemCommandInput,
  ) {
    super();
  }
}
