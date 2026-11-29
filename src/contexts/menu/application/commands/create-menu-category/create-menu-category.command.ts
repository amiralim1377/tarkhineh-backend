import { Command } from '@nestjs/cqrs';

export interface CreateMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn?: string | null;
  readonly descriptionFa?: string | null;
  readonly descriptionEn?: string | null;
  readonly imageId?: string | null;
  readonly displayOrder?: number;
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
