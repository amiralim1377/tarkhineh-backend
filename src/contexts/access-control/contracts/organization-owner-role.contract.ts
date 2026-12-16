import type { TransactionContext } from '../../../shared/application/ports/transaction-runner.port.js';

export const ORGANIZATION_OWNER_ROLE_PORT = Symbol(
  'ORGANIZATION_OWNER_ROLE_PORT',
);

export interface AssignOrganizationOwnerRoleInput {
  readonly organizationId: string;
  readonly organizationMembershipId: string;
  readonly assignedByUserId: string;
}

export interface TransferOrganizationOwnerRoleInput {
  readonly organizationId: string;
  readonly previousOwnerMembershipId: string;
  readonly newOwnerMembershipId: string;
  readonly assignedByUserId: string;
}

export interface OrganizationOwnerRolePort {
  /**
   * Assigns the reserved ORGANIZATION_OWNER system role to the owner's active
   * OrganizationMembership within the caller's database transaction.
   */
  assignOwnerRole(
    input: AssignOrganizationOwnerRoleInput,
    transactionContext: TransactionContext,
  ): Promise<void>;

  /**
   * Atomically revokes ORGANIZATION_OWNER from the previous owner's membership
   * and assigns it to the new owner's membership within the caller's transaction.
   */
  transferOwnerRole(
    input: TransferOrganizationOwnerRoleInput,
    transactionContext: TransactionContext,
  ): Promise<void>;
}
