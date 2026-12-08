export const MENU_CATEGORY_READ_AUTHORIZATION_PORT = Symbol(
  'MENU_CATEGORY_READ_AUTHORIZATION_PORT',
);

export interface MenuCategoryReadAuthorizationPort {
  canReadMenuCategory(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    readonly ownerBranchId: string | null;
  }): Promise<boolean>;

  canReadMenuCategories(input: {
    readonly actorUserId: string;
    readonly organizationId: string;
    /**
     * undefined: All categories (organization permission required).
     * null: Organization-owned categories only.
     * string: Categories owned by the specified branch.
     */
    readonly ownerBranchId?: string | null;
  }): Promise<boolean>;
}
