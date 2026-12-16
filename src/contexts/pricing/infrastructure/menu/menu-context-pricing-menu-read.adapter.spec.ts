import { describe, expect, it, vi } from 'vitest';
import type { PublicBranchMenuItemLookup } from '../../../menu/contracts/public-branch-menu-item-lookup.contract.js';
import { MenuContextPricingMenuReadAdapter } from './menu-context-pricing-menu-read.adapter.js';

describe('MenuContextPricingMenuReadAdapter', () => {
  it('maps Menu lookup items including basePriceInToman and priceOverrideInToman into PricingMenuOffering', async () => {
    const lookup: PublicBranchMenuItemLookup = {
      findById: vi.fn(),
      findByIds: vi.fn().mockResolvedValue([
        {
          branchMenuItemId: 'bmi-1',
          menuItemId: 'mi-1',
          organizationId: 'org-1',
          branchId: 'branch-1',
          organizationStatus: 'ACTIVE',
          branchStatus: 'ACTIVE',
          branchMenuItemStatus: 'ACTIVE',
          availability: 'AVAILABLE',
          menuItemStatus: 'ACTIVE',
          nameFa: 'کباب',
          nameEn: 'Kebab',
          imageId: null,
          basePriceInToman: 300_000,
          priceOverrideInToman: 320_000,
          effectivePriceInToman: 320_000,
        },
      ]),
      findBranchSummary: vi.fn().mockResolvedValue({
        branchId: 'branch-1',
        organizationId: 'org-1',
        nameFa: 'ونک',
        nameEn: 'Vanak',
        branchStatus: 'ACTIVE',
        organizationStatus: 'INACTIVE',
      }),
    };

    const adapter = new MenuContextPricingMenuReadAdapter(lookup);
    const offerings = await adapter.findOfferingsByIds(['bmi-1']);
    const offering = offerings.get('bmi-1');

    expect(offering).toEqual({
      branchMenuItemId: 'bmi-1',
      menuItemId: 'mi-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      isOrganizationActive: true,
      isBranchActive: true,
      isBranchMenuItemActive: true,
      isMenuItemActive: true,
      isAvailable: true,
      basePriceInToman: 300_000,
      priceOverrideInToman: 320_000,
    });

    const summary = await adapter.findBranchSummary('branch-1');
    expect(summary).toEqual({
      branchId: 'branch-1',
      organizationId: 'org-1',
      isOrganizationActive: false,
      isBranchActive: true,
    });
  });
});
