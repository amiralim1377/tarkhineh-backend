export const MENU_ITEM_READ_AUTHORIZATION_PORT = Symbol(
  'MENU_ITEM_READ_AUTHORIZATION_PORT',
);

export interface MenuItemReadAuthorizationPort {
  canReadMenuItem(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;

  canReadMenuItems(input: {
    readonly actorUserId: string;
    readonly organizationId: string;

    /**
     * undefined: All menu items (organization permission required).
     * null: Organization-owned menu items only.
     * string: Menu items owned by the specified branch.
     */
    readonly ownerBranchId?: string | null;
  }): Promise<boolean>;
}
