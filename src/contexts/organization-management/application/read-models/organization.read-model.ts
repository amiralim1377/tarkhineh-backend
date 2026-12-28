import type { OrganizationStatus } from '../../domain/types/lifecycle-status.js';

export interface OrganizationReadModel {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly ownerUserId: string;
  readonly status: OrganizationStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
