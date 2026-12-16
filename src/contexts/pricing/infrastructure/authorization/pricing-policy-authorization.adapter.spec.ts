import { describe, expect, it, vi } from 'vitest';
import type { AccessControlAuthorization } from '../../../access-control/contracts/authorization.contract.js';
import { PERMISSION_CODE } from '../../../access-control/contracts/permission-codes.contract.js';
import { PricingPolicyAuthorizationAdapter } from './pricing-policy-authorization.adapter.js';

describe('PricingPolicyAuthorizationAdapter', () => {
  it('checks dedicated organization and branch pricing read permissions without accepting broad dashboard permissions', async () => {
    const checkPermission = vi
      .fn()
      .mockResolvedValueOnce({ allowed: false })
      .mockResolvedValueOnce({ allowed: true });

    const adapter = new PricingPolicyAuthorizationAdapter({
      checkPermission,
    } as unknown as AccessControlAuthorization);

    const allowed = await adapter.canReadBranchPricingPolicy({
      actorUserId: 'user-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
    });

    expect(allowed).toBe(true);
    expect(checkPermission).toHaveBeenCalledTimes(2);
    expect(checkPermission).toHaveBeenNthCalledWith(1, {
      userId: 'user-1',
      organizationId: 'org-1',
      permissionCode: PERMISSION_CODE.ORGANIZATION_PRICING_POLICY_READ,
    });
    expect(checkPermission).toHaveBeenNthCalledWith(2, {
      userId: 'user-1',
      organizationId: 'org-1',
      permissionCode: PERMISSION_CODE.BRANCH_PRICING_POLICY_READ,
      branchId: 'branch-1',
    });
  });

  it('checks dedicated organization and branch pricing manage permissions and never accepts generic branch update permissions', async () => {
    const checkPermission = vi
      .fn()
      .mockImplementation(
        async (input: { permissionCode: string }) => ({
          allowed:
            input.permissionCode ===
            PERMISSION_CODE.ORGANIZATION_BRANCHES_UPDATE,
        }),
      );

    const adapter = new PricingPolicyAuthorizationAdapter({
      checkPermission,
    } as unknown as AccessControlAuthorization);

    const allowed = await adapter.canManageBranchPricingPolicy({
      actorUserId: 'user-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
    });

    expect(allowed).toBe(false);
    expect(checkPermission).toHaveBeenCalledTimes(2);
    expect(checkPermission).toHaveBeenNthCalledWith(1, {
      userId: 'user-1',
      organizationId: 'org-1',
      permissionCode: PERMISSION_CODE.ORGANIZATION_PRICING_POLICY_MANAGE,
    });
    expect(checkPermission).toHaveBeenNthCalledWith(2, {
      userId: 'user-1',
      organizationId: 'org-1',
      permissionCode: PERMISSION_CODE.BRANCH_PRICING_POLICY_MANAGE,
      branchId: 'branch-1',
    });
  });
});
