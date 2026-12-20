import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderBranchNotActiveError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.BRANCH_NOT_ACTIVE;

  constructor(branchId: string) {
    super(`Branch "${branchId}" or its organization is not active for orders.`);
  }
}
