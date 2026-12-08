import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { CART_APPLICATION_ERROR_CODE } from './cart-application-error-code.js';

export interface CartBranchConflictDetails {
  readonly customerBranchId: string;
  readonly guestBranchId: string;
  readonly customerItemCount: number;
  readonly guestItemCount: number;
}

export class CartBranchConflictResolutionRequiredError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.CONFLICT;

  override readonly code =
    CART_APPLICATION_ERROR_CODE.BRANCH_CONFLICT_RESOLUTION_REQUIRED;

  constructor(details: CartBranchConflictDetails) {
    super(
      `Customer cart (branch "${details.customerBranchId}") and guest cart (branch "${details.guestBranchId}") belong to different branches and require explicit replacement choice.`,
      {
        params: {
          customerBranchId: details.customerBranchId,
          guestBranchId: details.guestBranchId,
          customerItemCount: details.customerItemCount,
          guestItemCount: details.guestItemCount,
        },
      },
    );
  }
}
