import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';

export class BranchMenuItemAlreadyAssignedDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = 'BRANCH_MENU_ITEM.ALREADY_ASSIGNED';

  constructor(organizationId: string, branchId: string, menuItemId: string) {
    super(
      `Menu item "${menuItemId}" is already assigned to branch "${branchId}" in organization "${organizationId}".`,
    );
  }
}
