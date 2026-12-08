import { Query } from '@nestjs/cqrs';

import type { MenuCategoryReadModel } from '../menu-category.read-model.js';

export interface GetMenuCategoryByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly menuCategoryId: string;
}

export class GetMenuCategoryByIdQuery extends Query<MenuCategoryReadModel> {
  constructor(public readonly input: GetMenuCategoryByIdQueryInput) {
    super();
  }
}
