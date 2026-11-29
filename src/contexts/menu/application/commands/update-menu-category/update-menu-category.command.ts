import { Command } from '@nestjs/cqrs';

export interface UpdateMenuCategoryCommandInput {
  readonly organizationId: string;
  readonly menuCategoryId: string;
  readonly nameFa?: string;
  readonly nameEn?: string | null;
  readonly descriptionFa?: string | null;
  readonly descriptionEn?: string | null;
  readonly imageId?: string | null;
  readonly displayOrder?: number;
}

export class UpdateMenuCategoryCommand extends Command<void> {
  constructor(
    public readonly actorUserId: string,
    public readonly input: UpdateMenuCategoryCommandInput,
  ) {
    super();
  }
}
