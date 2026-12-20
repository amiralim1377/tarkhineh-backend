import type { IdentityUserStatus } from '../domain/types/identity-user-status.js';

export type IdentityAccessUserStatus = IdentityUserStatus;

export const IDENTITY_ACCESS_USER_LOOKUP = Symbol(
  'IDENTITY_ACCESS_USER_LOOKUP',
);

export interface IdentityAccessUserProfile {
  readonly id: string;
  readonly status: IdentityAccessUserStatus;
  readonly displayName: string | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
}

export interface IdentityAccessUserLookup {
  findStatusById(userId: string): Promise<IdentityAccessUserStatus | null>;

  findProfileById(userId: string): Promise<IdentityAccessUserProfile | null>;
}
