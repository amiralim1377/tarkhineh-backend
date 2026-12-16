import type { IdentityAccessUserStatus } from '../../../identity-access/contracts/user-lookup.contract.js';

export const USER_IDENTITY_READER_PORT = Symbol('USER_IDENTITY_READER_PORT');

export interface OrganizationUserIdentity {
  readonly id: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly status: IdentityAccessUserStatus;
  readonly displayName: string | null;
}

export interface UserIdentityReaderPort {
  findById(userId: string): Promise<OrganizationUserIdentity | null>;
}
