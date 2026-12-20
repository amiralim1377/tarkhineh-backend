import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderBranchNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.BRANCH_NOT_FOUND;

  constructor(branchId: string) {
    super(`Branch "${branchId}" was not found.`);
  }
}
