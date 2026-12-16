import { describe, expect, it } from 'vitest';
import { EffectivePriceResolutionPolicy } from '../../../../pricing/domain/policies/effective-price-resolution.policy.js';
import { InvalidPricingDataError } from '../../../../pricing/domain/errors/invalid-pricing-data.error.js';
import {
  PrismaBranchMenuItemReadMapper,
  type PrismaBranchMenuItemReadRecord,
} from './prisma-branch-menu-item-read.mapper.js';

function createRecord(
  overrides: Omit<Partial<PrismaBranchMenuItemReadRecord>, 'menuItem'> & {
    menuItem?: Partial<PrismaBranchMenuItemReadRecord['menuItem']>;
  } = {},
): PrismaBranchMenuItemReadRecord {
  const { menuItem, ...rest } = overrides;
  return {
    id: 'bmi-1',
    organizationId: 'org-1',
    branchId: 'branch-1',
    menuItemId: 'mi-1',
    priceOverride: null,
    status: 'ACTIVE',
    availability: 'AVAILABLE',
    createdAt: new Date('2026-12-10T10:00:00.000Z'),
    updatedAt: new Date('2026-12-10T10:00:00.000Z'),
    ...rest,
    menuItem: {
      ownerBranchId: null,
      nameFa: 'کباب',
      nameEn: 'Kebab',
      descriptionFa: null,
      descriptionEn: null,
      imageId: null,
      basePrice: 500_000n,
      status: 'ACTIVE',
      ...menuItem,
    },
  };
}

describe('PrismaBranchMenuItemReadMapper & Pricing Parity', () => {
  it('resolves effective display prices identically to Pricing EffectivePriceResolutionPolicy', () => {
    const baseOnly = PrismaBranchMenuItemReadMapper.toReadModel(
      createRecord({ priceOverride: null }),
    );
    const pricingBase = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 500_000,
      priceOverrideInToman: null,
    });
    expect(baseOnly.effectivePriceInToman).toBe(
      pricingBase.effectivePrice.amountInToman,
    );

    const overridden = PrismaBranchMenuItemReadMapper.toReadModel(
      createRecord({ priceOverride: 450_000n }),
    );
    const pricingOverride = EffectivePriceResolutionPolicy.resolve({
      basePriceInToman: 500_000,
      priceOverrideInToman: 450_000,
    });
    expect(overridden.effectivePriceInToman).toBe(
      pricingOverride.effectivePrice.amountInToman,
    );
  });

  it('rejects non-positive and unsafe integer persisted prices identically to Pricing invariants', () => {
    expect(() =>
      PrismaBranchMenuItemReadMapper.toReadModel(
        createRecord({ menuItem: { basePrice: 0n } }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      EffectivePriceResolutionPolicy.resolve({
        basePriceInToman: 0,
        priceOverrideInToman: null,
      }),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      PrismaBranchMenuItemReadMapper.toReadModel(
        createRecord({ priceOverride: -100n }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      EffectivePriceResolutionPolicy.resolve({
        basePriceInToman: 500_000,
        priceOverrideInToman: -100,
      }),
    ).toThrow(InvalidPricingDataError);

    expect(() =>
      PrismaBranchMenuItemReadMapper.toReadModel(
        createRecord({
          menuItem: { basePrice: BigInt(Number.MAX_SAFE_INTEGER) + 1n },
        }),
      ),
    ).toThrow(RangeError);
  });
});
