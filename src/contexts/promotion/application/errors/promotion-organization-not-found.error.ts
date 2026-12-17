import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { PROMOTION_APPLICATION_ERROR_CODE } from './promotion-application-error-code.js';

export class PromotionOrganizationNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;
  override readonly code =
    PROMOTION_APPLICATION_ERROR_CODE.ORGANIZATION_NOT_FOUND;

  constructor(organizationId: string) {
    super(`Organization "${organizationId}" was not found.`, {
      params: { organizationId },
    });
  }
}
