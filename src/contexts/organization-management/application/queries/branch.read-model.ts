import type { BranchStatus } from '../../domain/types/lifecycle-status.js';

export interface BranchReadModel {
  readonly id: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn: string | null;
  readonly slug: string;
  readonly status: BranchStatus;
  readonly phoneNumber: string | null;
  readonly addressFa: string;
  readonly addressEn: string | null;
  readonly cityFa: string;
  readonly cityEn: string | null;
  readonly postalCode: string | null;
  readonly countryCode: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly timeZoneId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
