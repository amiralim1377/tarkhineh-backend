import { Command } from '@nestjs/cqrs';

export interface CreateMenuItemCommandInput {
  readonly organizationId: string;
  readonly ownerBranchId?: string | null;
  readonly nameFa: string;
  readonly nameEn?: string | null;
  readonly descriptionFa?: string | null;
  readonly descriptionEn?: string | null;
  readonly imageId?: string | null;
  readonly basePriceInToman: number;
}

export interface CreateMenuItemResult {
  readonly menuItemId: string;
}

export class CreateMenuItemCommand extends Command<CreateMenuItemResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: CreateMenuItemCommandInput,
  ) {
    super();
  }
}
