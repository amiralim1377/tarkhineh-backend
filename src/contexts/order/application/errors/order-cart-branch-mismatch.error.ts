import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORDER_APPLICATION_ERROR_CODE } from './order-application-error-code.js';

export class OrderCartBranchMismatchError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.BUSINESS_RULE;

  override readonly code = ORDER_APPLICATION_ERROR_CODE.CART_BRANCH_MISMATCH;

  constructor(expectedBranchId: string, cartBranchId: string) {
    super(
      `Requested branch "${expectedBranchId}" does not match cart branch "${cartBranchId}".`,
    );
  }
}
