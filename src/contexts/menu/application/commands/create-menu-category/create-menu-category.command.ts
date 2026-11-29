import { Command } from '@nestjs/cqrs';

export interface CreateMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly ownerBranchId?: string | null;
  readonly nameFa: string;
  readonly nameEn?: string | null;
  readonly descriptionFa?: string | null;
  readonly descriptionEn?: string | null;
  readonly imageId?: string | null;
}

export interface CreateMenuCategoryResult {
  readonly menuCategoryId: string;
}

export class CreateMenuCategoryCommand extends Command<CreateMenuCategoryResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: CreateMenuCategoryCommandInput,
  ) {
    super();
  }
}
