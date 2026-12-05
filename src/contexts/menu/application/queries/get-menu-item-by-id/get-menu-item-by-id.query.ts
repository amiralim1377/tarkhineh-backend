import { Query } from '@nestjs/cqrs';

import type { MenuItemReadModel } from '../menu-item.read-model.js';

export interface GetMenuItemByIdQueryInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly menuItemId: string;
}

export class GetMenuItemByIdQuery extends Query<MenuItemReadModel> {
  constructor(public readonly input: GetMenuItemByIdQueryInput) {
    super();
  }
}
