import { DomainError } from '../../../../shared/domain/errors/domain-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_ERROR_CODE } from './cart.error.js';

export class CartBranchMismatchDomainError extends DomainError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code = CART_ERROR_CODE.BRANCH_MISMATCH;

  constructor(cartBranchId: string, itemBranchId: string) {
    super(
      `Cannot add an item from branch "${itemBranchId}" to a cart belonging to branch "${cartBranchId}".`,
      {
        params: {
          cartBranchId,
          itemBranchId,
        },
      },
    );
  }
}
