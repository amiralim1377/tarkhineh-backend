import { ApplicationError } from '../../../../shared/application/errors/application-error.js';
import { ERROR_CATEGORY } from '../../../../shared/errors/error-category.js';
import { ORGANIZATION_MANAGEMENT_APPLICATION_ERROR_CODE } from './organization-management-application-error-code.js';

export class BranchMembershipNotFoundError extends ApplicationError {
  override readonly category = ERROR_CATEGORY.NOT_FOUND;

  override readonly code =
    ORGANIZATION_MANAGEMENT_APPLICATION_ERROR_CODE.BRANCH_MEMBERSHIP_NOT_FOUND;

  constructor(organizationId: string, branchId: string, membershipId: string) {
    super(
      `Branch membership "${membershipId}" was not found for branch "${branchId}" in organization "${organizationId}".`,
    );
  }
}
