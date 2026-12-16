import type { BranchMenuItemReadModel } from '../../../application/queries/branch-menu-item.read-model.js';

export interface PrismaBranchMenuItemReadRecord {
  id: string;
  organizationId: string;
  branchId: string;
  menuItemId: string;
  priceOverride: bigint | null;
  status: BranchMenuItemReadModel['status'];
  availability: BranchMenuItemReadModel['availability'];
  createdAt: Date;
  updatedAt: Date;

  menuItem: {
    ownerBranchId: string | null;
    nameFa: string;
    nameEn: string | null;
    descriptionFa: string | null;
    descriptionEn: string | null;
    imageId: string | null;
    basePrice: bigint;
    status: BranchMenuItemReadModel['menuItem']['status'];
  };
}

export class PrismaBranchMenuItemReadMapper {
  static toReadModel(
    record: PrismaBranchMenuItemReadRecord,
  ): BranchMenuItemReadModel {
    const priceOverrideInToman =
      record.priceOverride === null ? null : Number(record.priceOverride);

    const basePriceInToman = Number(record.menuItem.basePrice);

    const effectivePriceInToman = Number(
      record.priceOverride ?? record.menuItem.basePrice,
    );

    if (
      (priceOverrideInToman !== null &&
        (!Number.isSafeInteger(priceOverrideInToman) ||
          priceOverrideInToman <= 0)) ||
      !Number.isSafeInteger(basePriceInToman) ||
      basePriceInToman <= 0 ||
      !Number.isSafeInteger(effectivePriceInToman) ||
      effectivePriceInToman <= 0
    ) {
      throw new RangeError(
        `Persisted branch menu item price is not a positive safe integer. ID: ${record.id}`,
      );
    }

    return {
      id: record.id,
      organizationId: record.organizationId,
      branchId: record.branchId,
      menuItemId: record.menuItemId,

      priceOverrideInToman,
      effectivePriceInToman,

      status: record.status,
      availability: record.availability,

      menuItem: {
        ownerBranchId: record.menuItem.ownerBranchId,
        nameFa: record.menuItem.nameFa,
        nameEn: record.menuItem.nameEn,
        descriptionFa: record.menuItem.descriptionFa,
        descriptionEn: record.menuItem.descriptionEn,
        imageId: record.menuItem.imageId,
        basePriceInToman,
        status: record.menuItem.status,
      },

      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
