// ============================================================
// PERMISSION CODES
// ============================================================

export const PERMISSION_CODE = {
  // Organization
  ORGANIZATION_READ: 'organization.read',
  ORGANIZATION_UPDATE: 'organization.update',

  // Organization - Branches
  ORGANIZATION_BRANCHES_READ: 'organization.branches.read',
  ORGANIZATION_BRANCHES_CREATE: 'organization.branches.create',
  ORGANIZATION_BRANCHES_UPDATE: 'organization.branches.update',
  ORGANIZATION_BRANCHES_SUSPEND: 'organization.branches.suspend',

  // Organization - Members
  ORGANIZATION_MEMBERS_READ: 'organization.members.read',
  ORGANIZATION_MEMBERS_ADD: 'organization.members.add',
  ORGANIZATION_MEMBERS_INVITE: 'organization.members.invite',
  ORGANIZATION_MEMBERS_UPDATE: 'organization.members.update',
  ORGANIZATION_MEMBERS_REMOVE: 'organization.members.remove',

  // Organization - Roles
  ORGANIZATION_ROLES_ASSIGN: 'organization.roles.assign',
  ORGANIZATION_ROLES_READ: 'organization.roles.read',
  ORGANIZATION_ROLES_CREATE: 'organization.roles.create',
  ORGANIZATION_ROLES_UPDATE: 'organization.roles.update',
  ORGANIZATION_ROLES_ARCHIVE: 'organization.roles.archive',

  // Organization - Member Permission Overrides
  ORGANIZATION_MEMBERS_PERMISSIONS_MANAGE:
    'organization.members.permissions.manage',

  // Organization - Menu Categories
  ORGANIZATION_MENU_CATEGORIES_CREATE: 'organization.menu.categories.create',
  ORGANIZATION_MENU_CATEGORIES_UPDATE: 'organization.menu.categories.update',
  ORGANIZATION_MENU_CATEGORIES_STATUS_MANAGE:
    'organization.menu.categories.status.manage',
  ORGANIZATION_MENU_CATEGORIES_ARCHIVE: 'organization.menu.categories.archive',
  ORGANIZATION_MENU_CATEGORIES_RESTORE: 'organization.menu.categories.restore',
  ORGANIZATION_MENU_CATEGORIES_READ: 'organization.menu.categories.read',

  // Organization - Menu Items
  ORGANIZATION_MENU_ITEMS_CREATE: 'organization.menu.items.create',
  ORGANIZATION_MENU_ITEMS_UPDATE: 'organization.menu.items.update',
  ORGANIZATION_MENU_ITEMS_BASE_PRICE_CHANGE:
    'organization.menu.items.base-price.change',
  ORGANIZATION_MENU_ITEMS_STATUS_MANAGE:
    'organization.menu.items.status.manage',
  ORGANIZATION_MENU_ITEMS_ARCHIVE: 'organization.menu.items.archive',
  ORGANIZATION_MENU_ITEMS_RESTORE: 'organization.menu.items.restore',
  ORGANIZATION_MENU_ITEMS_READ: 'organization.menu.items.read',

  // Organization - Branch Menu Category Assignment
  ORGANIZATION_MENU_CATEGORIES_ASSIGN: 'organization.menu.categories.assign',
  ORGANIZATION_MENU_CATEGORIES_VISIBILITY_MANAGE:
    'organization.menu.categories.visibility.manage',
  ORGANIZATION_MENU_CATEGORIES_DISPLAY_ORDER_MANAGE:
    'organization.menu.categories.display-order.manage',

  // Organization - Branch Menu Item Assignment
  ORGANIZATION_MENU_ITEMS_ASSIGN: 'organization.menu.items.assign',
  ORGANIZATION_MENU_ITEMS_PRICE_OVERRIDE_MANAGE:
    'organization.menu.items.price-override.manage',
  ORGANIZATION_MENU_ITEMS_AVAILABILITY_MANAGE:
    'organization.menu.items.availability.manage',

  // Organization - Branch Menu Item Category Assignment
  ORGANIZATION_MENU_ITEM_CATEGORIES_ASSIGN:
    'organization.menu.item-categories.assign',
  ORGANIZATION_MENU_ITEM_CATEGORIES_DISPLAY_ORDER_MANAGE:
    'organization.menu.item-categories.display-order.manage',
  ORGANIZATION_MENU_ITEM_CATEGORIES_REMOVE:
    'organization.menu.item-categories.remove',

  // Organization - Pricing Policy
  ORGANIZATION_PRICING_POLICY_READ: 'organization.pricing.policy.read',
  ORGANIZATION_PRICING_POLICY_MANAGE: 'organization.pricing.policy.manage',

  // Organization - Promotions, Campaigns & Coupons
  ORGANIZATION_CAMPAIGNS_READ: 'organization.campaigns.read',
  ORGANIZATION_CAMPAIGNS_MANAGE: 'organization.campaigns.manage',
  ORGANIZATION_PROMOTIONS_READ: 'organization.promotions.read',
  ORGANIZATION_PROMOTIONS_MANAGE: 'organization.promotions.manage',
  ORGANIZATION_COUPONS_READ: 'organization.coupons.read',
  ORGANIZATION_COUPONS_MANAGE: 'organization.coupons.manage',

  // Organization - Orders
  ORGANIZATION_ORDERS_READ: 'organization.orders.read',
  ORGANIZATION_ORDERS_MANAGE: 'organization.orders.manage',

  // Branch - Dashboard
  BRANCH_DASHBOARD_READ: 'branch.dashboard.read',

  // Branch - Staff
  BRANCH_STAFF_READ: 'branch.staff.read',
  BRANCH_STAFF_ADD: 'branch.staff.add',
  BRANCH_STAFF_INVITE: 'branch.staff.invite',
  BRANCH_STAFF_UPDATE: 'branch.staff.update',
  BRANCH_STAFF_SUSPEND: 'branch.staff.suspend',
  BRANCH_STAFF_REMOVE: 'branch.staff.remove',

  // Branch - Profile
  BRANCH_PROFILE_UPDATE: 'branch.profile.update',

  // Branch - Roles
  BRANCH_ROLES_ASSIGN: 'branch.roles.assign',

  // Branch - Menu Categories
  BRANCH_MENU_CATEGORIES_CREATE: 'branch.menu.categories.create',
  BRANCH_MENU_CATEGORIES_UPDATE: 'branch.menu.categories.update',
  BRANCH_MENU_CATEGORIES_STATUS_MANAGE: 'branch.menu.categories.status.manage',
  BRANCH_MENU_CATEGORIES_ARCHIVE: 'branch.menu.categories.archive',
  BRANCH_MENU_CATEGORIES_RESTORE: 'branch.menu.categories.restore',
  BRANCH_MENU_CATEGORIES_READ: 'branch.menu.categories.read',

  // Branch - Menu Items
  BRANCH_MENU_ITEMS_CREATE: 'branch.menu.items.create',
  BRANCH_MENU_ITEMS_UPDATE: 'branch.menu.items.update',
  BRANCH_MENU_ITEMS_BASE_PRICE_CHANGE: 'branch.menu.items.base-price.change',
  BRANCH_MENU_ITEMS_STATUS_MANAGE: 'branch.menu.items.status.manage',
  BRANCH_MENU_ITEMS_ARCHIVE: 'branch.menu.items.archive',
  BRANCH_MENU_ITEMS_RESTORE: 'branch.menu.items.restore',
  BRANCH_MENU_ITEMS_READ: 'branch.menu.items.read',

  // Branch - Branch Menu Category Assignment
  BRANCH_MENU_CATEGORIES_ASSIGN: 'branch.menu.categories.assign',
  BRANCH_MENU_CATEGORIES_VISIBILITY_MANAGE:
    'branch.menu.categories.visibility.manage',
  BRANCH_MENU_CATEGORIES_DISPLAY_ORDER_MANAGE:
    'branch.menu.categories.display-order.manage',

  // Branch - Branch Menu Item Assignment
  BRANCH_MENU_ITEMS_ASSIGN: 'branch.menu.items.assign',
  BRANCH_MENU_ITEMS_PRICE_OVERRIDE_MANAGE:
    'branch.menu.items.price-override.manage',
  BRANCH_MENU_ITEMS_AVAILABILITY_MANAGE:
    'branch.menu.items.availability.manage',

  // Branch - Branch Menu Item Category Assignment
  BRANCH_MENU_ITEM_CATEGORIES_ASSIGN: 'branch.menu.item-categories.assign',
  BRANCH_MENU_ITEM_CATEGORIES_DISPLAY_ORDER_MANAGE:
    'branch.menu.item-categories.display-order.manage',
  BRANCH_MENU_ITEM_CATEGORIES_REMOVE: 'branch.menu.item-categories.remove',

  // Branch - Pricing Policy
  BRANCH_PRICING_POLICY_READ: 'branch.pricing.policy.read',
  BRANCH_PRICING_POLICY_MANAGE: 'branch.pricing.policy.manage',

  // Branch - Promotions, Campaigns & Coupons
  BRANCH_CAMPAIGNS_READ: 'branch.campaigns.read',
  BRANCH_CAMPAIGNS_MANAGE: 'branch.campaigns.manage',
  BRANCH_PROMOTIONS_READ: 'branch.promotions.read',
  BRANCH_PROMOTIONS_MANAGE: 'branch.promotions.manage',
  BRANCH_COUPONS_READ: 'branch.coupons.read',
  BRANCH_COUPONS_MANAGE: 'branch.coupons.manage',

  // Branch - Orders
  BRANCH_ORDERS_READ: 'branch.orders.read',
  BRANCH_ORDERS_MANAGE: 'branch.orders.manage',

  // Organization - Payments & Refunds
  ORGANIZATION_PAYMENTS_READ: 'organization.payments.read',
  ORGANIZATION_PAYMENTS_MANAGE: 'organization.payments.manage',
  ORGANIZATION_PAYMENTS_REFUNDS_REQUEST:
    'organization.payments.refunds.request',
  ORGANIZATION_PAYMENTS_REFUNDS_APPROVE:
    'organization.payments.refunds.approve',

  // Branch - Payments & Refunds
  BRANCH_PAYMENTS_READ: 'branch.payments.read',
  BRANCH_PAYMENTS_ROUTING_MANAGE: 'branch.payments.routing.manage',
  BRANCH_PAYMENTS_REFUNDS_REQUEST: 'branch.payments.refunds.request',
} as const;

export type PermissionCode =
  (typeof PERMISSION_CODE)[keyof typeof PERMISSION_CODE];

// ============================================================
// PERMISSION TARGET SCOPE
// ============================================================

export const PERMISSION_RESOURCE_LEVEL = {
  ORGANIZATION: 'ORGANIZATION',
  BRANCH: 'BRANCH',
} as const;

export type PermissionResourceLevel =
  (typeof PERMISSION_RESOURCE_LEVEL)[keyof typeof PERMISSION_RESOURCE_LEVEL];

// ============================================================
// PERMISSION ACTIONS
// ============================================================

export const PERMISSION_ACTION = {
  READ: 'READ',
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  INVITE: 'INVITE',
  SUSPEND: 'SUSPEND',
  REMOVE: 'REMOVE',
  ASSIGN: 'ASSIGN',
  ARCHIVE: 'ARCHIVE',
  MANAGE: 'MANAGE',
  RESTORE: 'RESTORE',
  APPROVE: 'APPROVE',
} as const;

export type PermissionAction =
  (typeof PERMISSION_ACTION)[keyof typeof PERMISSION_ACTION];

// ============================================================
// PERMISSION RESOURCES
// ============================================================

export const PERMISSION_RESOURCE = {
  ORGANIZATION: 'organization',
  ORGANIZATION_BRANCHES: 'organization.branches',
  ORGANIZATION_MEMBERS: 'organization.members',
  ORGANIZATION_ROLES: 'organization.roles',
  ORGANIZATION_MEMBERS_PERMISSIONS: 'organization.members.permissions',
  ORGANIZATION_MENU_CATEGORIES: 'organization.menu.categories',
  ORGANIZATION_MENU_ITEMS: 'organization.menu.items',
  ORGANIZATION_MENU_ITEM_CATEGORIES: 'organization.menu.item-categories',
  ORGANIZATION_PRICING_POLICY: 'organization.pricing.policy',
  ORGANIZATION_CAMPAIGNS: 'organization.campaigns',
  ORGANIZATION_PROMOTIONS: 'organization.promotions',
  ORGANIZATION_COUPONS: 'organization.coupons',
  ORGANIZATION_ORDERS: 'organization.orders',

  BRANCH_DASHBOARD: 'branch.dashboard',
  BRANCH_STAFF: 'branch.staff',
  BRANCH_ROLES: 'branch.roles',
  BRANCH_PROFILE: 'branch.profile',
  BRANCH_MENU_CATEGORIES: 'branch.menu.categories',
  BRANCH_MENU_ITEMS: 'branch.menu.items',
  BRANCH_MENU_ITEM_CATEGORIES: 'branch.menu.item-categories',
  BRANCH_PRICING_POLICY: 'branch.pricing.policy',
  BRANCH_CAMPAIGNS: 'branch.campaigns',
  BRANCH_PROMOTIONS: 'branch.promotions',
  BRANCH_COUPONS: 'branch.coupons',
  BRANCH_ORDERS: 'branch.orders',
  ORGANIZATION_PAYMENTS: 'organization.payments',
  ORGANIZATION_PAYMENTS_REFUNDS: 'organization.payments.refunds',
  BRANCH_PAYMENTS: 'branch.payments',
  BRANCH_PAYMENTS_ROUTING: 'branch.payments.routing',
  BRANCH_PAYMENTS_REFUNDS: 'branch.payments.refunds',
} as const;

export type PermissionResource =
  (typeof PERMISSION_RESOURCE)[keyof typeof PERMISSION_RESOURCE];

// ============================================================
// LOCALIZED TEXT
// ============================================================

export interface LocalizedText {
  readonly en: string;
  readonly fa: string;
}

// ============================================================
// PERMISSION DEFINITION
// ============================================================

export interface PermissionDefinition {
  readonly code: PermissionCode;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  //organization or branch در چه سطحی؟
  readonly resourceLevel: PermissionResourceLevel;
  //  مربوط به چه چیزی؟  کارکنان، داشبورد، نقش‌ها، اعضا
  readonly resource: PermissionResource;
  readonly action: PermissionAction;
  readonly delegable: boolean;
}

type PermissionMetadata = Omit<PermissionDefinition, 'code'>;

// ============================================================
// PERMISSION REGISTRY
// ============================================================

export const PERMISSION_CATALOG = {
  // ----------------------------------------------------------
  // ORGANIZATION
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_READ]: {
    name: {
      en: 'View Organization',
      fa: 'مشاهده سازمان',
    },
    description: {
      en: 'Allows viewing organization information and details.',
      fa: 'امکان مشاهده اطلاعات و جزئیات سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_UPDATE]: {
    name: {
      en: 'Update Organization',
      fa: 'ویرایش سازمان',
    },
    description: {
      en: 'Allows updating organization information and settings.',
      fa: 'امکان ویرایش اطلاعات و تنظیمات سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION,
    action: PERMISSION_ACTION.UPDATE,
    delegable: false,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - BRANCHES
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_BRANCHES_READ]: {
    name: {
      en: 'View Organization Branches',
      fa: 'مشاهده شعب سازمان',
    },
    description: {
      en: 'Allows viewing branches belonging to the organization.',
      fa: 'امکان مشاهده شعب متعلق به سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_BRANCHES,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_BRANCHES_CREATE]: {
    name: {
      en: 'Create Branch',
      fa: 'ایجاد شعبه',
    },
    description: {
      en: 'Allows creating new branches within the organization.',
      fa: 'امکان ایجاد شعبه جدید در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_BRANCHES,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_BRANCHES_UPDATE]: {
    name: {
      en: 'Update Branch',
      fa: 'ویرایش شعبه',
    },
    description: {
      en: 'Allows updating branch information and configuration.',
      fa: 'امکان ویرایش اطلاعات و تنظیمات شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_BRANCHES,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_BRANCHES_SUSPEND]: {
    name: {
      en: 'Suspend Branch',
      fa: 'تعلیق شعبه',
    },
    description: {
      en: 'Allows suspending or reactivating a branch.',
      fa: 'امکان تعلیق یا فعال‌سازی مجدد شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_BRANCHES,
    action: PERMISSION_ACTION.SUSPEND,
    delegable: false,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - MEMBERS
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MEMBERS_READ]: {
    name: {
      en: 'View Organization Members',
      fa: 'مشاهده اعضای سازمان',
    },
    description: {
      en: 'Allows viewing members and their membership information.',
      fa: 'امکان مشاهده اعضا و اطلاعات عضویت آن‌ها را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MEMBERS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MEMBERS_ADD]: {
    name: {
      en: 'Add Organization Member',
      fa: 'افزودن عضو سازمان',
    },
    description: {
      en: 'Allows adding existing users as active members of the organization.',
      fa: 'امکان افزودن مستقیم کاربران موجود به‌عنوان اعضای فعال سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MEMBERS,
    action: PERMISSION_ACTION.CREATE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_MEMBERS_INVITE]: {
    name: {
      en: 'Invite Organization Member',
      fa: 'دعوت عضو به سازمان',
    },
    description: {
      en: 'Allows inviting users to join the organization.',
      fa: 'امکان دعوت کاربران برای عضویت در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MEMBERS,
    action: PERMISSION_ACTION.INVITE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MEMBERS_UPDATE]: {
    name: {
      en: 'Update Organization Membership',
      fa: 'ویرایش عضویت سازمان',
    },
    description: {
      en: 'Allows updating organization membership information and status.',
      fa: 'امکان ویرایش اطلاعات و وضعیت عضویت اعضای سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MEMBERS,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MEMBERS_REMOVE]: {
    name: {
      en: 'Remove Organization Member',
      fa: 'لغو عضویت در سازمان',
    },
    description: {
      en: 'Allows removing users from the organization.',
      fa: 'امکان لغو عضویت کاربران در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MEMBERS,
    action: PERMISSION_ACTION.REMOVE,
    delegable: false,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - ROLES
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_ROLES_ASSIGN]: {
    name: {
      en: 'Assign Organization Roles',
      fa: 'تخصیص نقش سازمانی',
    },
    description: {
      en: 'Allows assigning authorized roles to organization members.',
      fa: 'امکان تخصیص نقش‌های مجاز به اعضای سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ROLES,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_ROLES_READ]: {
    name: {
      en: 'View Organization Roles',
      fa: 'مشاهده نقش‌های سازمانی',
    },
    description: {
      en: 'Allows viewing system and organization-defined roles.',
      fa: 'امکان مشاهده نقش‌های سیستمی و نقش‌های تعریف‌شده توسط سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ROLES,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_ROLES_CREATE]: {
    name: {
      en: 'Create Organization Role',
      fa: 'ایجاد نقش سازمانی',
    },
    description: {
      en: 'Allows creating custom roles within the organization.',
      fa: 'امکان ایجاد نقش‌های سفارشی در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ROLES,
    action: PERMISSION_ACTION.CREATE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_ROLES_UPDATE]: {
    name: {
      en: 'Update Organization Role',
      fa: 'ویرایش نقش سازمانی',
    },
    description: {
      en: 'Allows updating organization-defined role details and permissions.',
      fa: 'امکان ویرایش مشخصات و دسترسی‌های نقش‌های تعریف‌شده توسط سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ROLES,
    action: PERMISSION_ACTION.UPDATE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_ROLES_ARCHIVE]: {
    name: {
      en: 'Archive Organization Role',
      fa: 'بایگانی نقش سازمانی',
    },
    description: {
      en: 'Allows archiving organization-defined roles.',
      fa: 'امکان بایگانی نقش‌های تعریف‌شده توسط سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ROLES,
    action: PERMISSION_ACTION.ARCHIVE,
    delegable: false,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - MEMBER PERMISSION OVERRIDES
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MEMBERS_PERMISSIONS_MANAGE]: {
    name: {
      en: 'Manage Member Permissions',
      fa: 'مدیریت دسترسی‌های اعضای سازمان',
    },
    description: {
      en: 'Allows managing permission overrides for organization members, including branch-specific overrides.',
      fa: 'امکان مدیریت تغییرات دسترسی اعضای سازمان، از جمله دسترسی‌های اختصاصی هر شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MEMBERS_PERMISSIONS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: false,
  },
  // ----------------------------------------------------------
  // ORGANIZATION - MENU CATEGORIES
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_CREATE]: {
    name: {
      en: 'Create Menu Category',
      fa: 'ایجاد دسته‌بندی منو',
    },
    description: {
      en: 'Allows creating menu categories within the organization.',
      fa: 'امکان ایجاد دسته‌بندی منو در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_UPDATE]: {
    name: {
      en: 'Update Menu Category',
      fa: 'ویرایش دسته‌بندی منو',
    },
    description: {
      en: 'Allows updating menu category details within the organization.',
      fa: 'امکان ویرایش اطلاعات دسته‌بندی‌های منو در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },
  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_STATUS_MANAGE]: {
    name: {
      en: 'Manage Menu Category Status',
      fa: 'مدیریت وضعیت دسته‌بندی منو',
    },
    description: {
      en: 'Allows activating and deactivating menu categories within the organization.',
      fa: 'امکان فعال‌سازی و غیرفعال‌سازی دسته‌بندی‌های منو در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_ARCHIVE]: {
    name: {
      en: 'Archive Menu Category',
      fa: 'بایگانی دسته‌بندی منو',
    },
    description: {
      en: 'Allows archiving menu categories within the organization.',
      fa: 'امکان بایگانی دسته‌بندی‌های منو در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.ARCHIVE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_RESTORE]: {
    name: {
      en: 'Restore Organization Menu Category',
      fa: 'بازیابی دسته‌بندی منوی سازمان',
    },
    description: {
      en: 'Allows restoring archived menu categories within the organization.',
      fa: 'امکان بازیابی دسته‌بندی‌های بایگانی‌شده منو در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.RESTORE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_READ]: {
    name: {
      en: 'View Organization Menu Categories',
      fa: 'مشاهده دسته‌بندی‌های منوی سازمان',
    },
    description: {
      en: 'Allows viewing menu categories within the organization.',
      fa: 'امکان مشاهده دسته‌بندی‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - MENU ITEM
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_CREATE]: {
    name: {
      en: 'Create Menu Item',
      fa: 'ایجاد آیتم منو',
    },
    description: {
      en: 'Allows creating menu items within the organization.',
      fa: 'امکان ایجاد آیتم منو در سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_UPDATE]: {
    name: {
      en: 'Update Menu Item',
      fa: 'ویرایش آیتم منو',
    },
    description: {
      en: 'Allows updating menu items within the organization.',
      fa: 'امکان ویرایش آیتم‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_BASE_PRICE_CHANGE]: {
    name: {
      en: 'Change Menu Item Base Price',
      fa: 'تغییر قیمت پایه آیتم منو',
    },
    description: {
      en: 'Allows changing the base price of menu items within the organization.',
      fa: 'امکان تغییر قیمت پایه آیتم‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_STATUS_MANAGE]: {
    name: {
      en: 'Manage Menu Item Status',
      fa: 'مدیریت وضعیت آیتم منو',
    },
    description: {
      en: 'Allows managing the status of menu items within the organization.',
      fa: 'امکان مدیریت وضعیت آیتم‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_ARCHIVE]: {
    name: {
      en: 'Archive Menu Item',
      fa: 'بایگانی آیتم منو',
    },
    description: {
      en: 'Allows archiving menu items within the organization.',
      fa: 'امکان بایگانی آیتم‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.ARCHIVE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_RESTORE]: {
    name: {
      en: 'Restore Menu Item',
      fa: 'بازیابی آیتم منو',
    },
    description: {
      en: 'Allows restoring archived menu items within the organization.',
      fa: 'امکان بازیابی آیتم‌های بایگانی‌شده منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.RESTORE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_READ]: {
    name: {
      en: 'View Organization Menu Items',
      fa: 'مشاهده آیتم‌های منوی سازمان',
    },
    description: {
      en: 'Allows viewing menu items within the organization.',
      fa: 'امکان مشاهده آیتم‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - MENU CATEGORY ASSIGNMENT
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_ASSIGN]: {
    name: {
      en: 'Assign Menu Categories to Branches',
      fa: 'تخصیص دسته‌بندی‌های منو به شعب',
    },
    description: {
      en: 'Allows assigning existing menu categories to branches within the organization.',
      fa: 'امکان تخصیص دسته‌بندی‌های موجود منو به شعب مختلف سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_VISIBILITY_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Category Visibility',
      fa: 'مدیریت وضعیت نمایش دسته‌بندی در شعب',
    },
    description: {
      en: 'Allows managing the visibility of menu category assignments across branches within the organization.',
      fa: 'امکان مدیریت وضعیت نمایش دسته‌بندی‌های تخصیص‌یافته به شعب سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_CATEGORIES_DISPLAY_ORDER_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Category Display Order',
      fa: 'مدیریت ترتیب نمایش دسته‌بندی‌ها در شعب',
    },
    description: {
      en: 'Allows changing the display order of menu category assignments across branches within the organization.',
      fa: 'امکان تغییر ترتیب نمایش دسته‌بندی‌های تخصیص‌یافته به شعب سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - MENU ITEM ASSIGNMENT
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_ASSIGN]: {
    name: {
      en: 'Assign Menu Items to Branches',
      fa: 'تخصیص آیتم‌های منو به شعب',
    },
    description: {
      en: 'Allows assigning existing menu items to branches within the organization.',
      fa: 'امکان تخصیص آیتم‌های موجود منو به شعب مختلف سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_AVAILABILITY_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Availability',
      fa: 'مدیریت وضعیت موجودی آیتم‌های منو در شعب',
    },
    description: {
      en: 'Allows managing the availability of menu items assigned to branches within the organization.',
      fa: 'امکان مدیریت وضعیت در دسترس بودن آیتم‌های تخصیص‌یافته به شعب مختلف سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEMS_PRICE_OVERRIDE_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Price Overrides',
      fa: 'مدیریت قیمت اختصاصی آیتم‌های منو در شعب',
    },
    description: {
      en: 'Allows managing branch-specific price overrides for menu items within the organization.',
      fa: 'امکان مدیریت قیمت اختصاصی آیتم‌های منو در شعب مختلف سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEMS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  // ---------------------------------------------------------
  // ORGANIZATION - Branch Menu Item Category Assignment
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEM_CATEGORIES_ASSIGN]: {
    name: {
      en: 'Assign Menu Items to Branch Menu Categories',
      fa: 'تخصیص آیتم‌های منوی شعب به دسته‌بندی‌های منو',
    },
    description: {
      en: 'Allows assigning branch menu items to branch menu categories within the organization.',
      fa: 'امکان تخصیص آیتم‌های منوی شعب به دسته‌بندی‌های منوی شعب مختلف سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEM_CATEGORIES,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEM_CATEGORIES_DISPLAY_ORDER_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Category Display Order',
      fa: 'مدیریت ترتیب نمایش آیتم‌ها در دسته‌بندی‌های منوی شعب',
    },
    description: {
      en: 'Allows changing the display order of menu items within branch menu categories across the organization.',
      fa: 'امکان تغییر ترتیب نمایش آیتم‌های منو در دسته‌بندی‌های منوی شعب مختلف سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEM_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_MENU_ITEM_CATEGORIES_REMOVE]: {
    name: {
      en: 'Remove Menu Items from Branch Menu Categories',
      fa: 'حذف آیتم‌های منو از دسته‌بندی‌های منوی شعب',
    },
    description: {
      en: 'Allows removing menu item assignments from branch menu categories within the organization.',
      fa: 'امکان حذف اتصال آیتم‌های منوی شعب به دسته‌بندی‌های منوی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_MENU_ITEM_CATEGORIES,
    action: PERMISSION_ACTION.REMOVE,
    delegable: true,
  },

  // ----------------------------------------------------------
  // BRANCH - DASHBOARD
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_DASHBOARD_READ]: {
    name: {
      en: 'View Branch Dashboard',
      fa: 'مشاهده داشبورد شعبه',
    },
    description: {
      en: 'Allows viewing the dashboard of an authorized branch.',
      fa: 'امکان مشاهده داشبورد شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_DASHBOARD,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  // ----------------------------------------------------------
  // BRANCH - STAFF
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_STAFF_READ]: {
    name: {
      en: 'View Branch Staff',
      fa: 'مشاهده کارکنان شعبه',
    },
    description: {
      en: 'Allows viewing employees and their membership information.',
      fa: 'امکان مشاهده کارکنان و اطلاعات عضویت آن‌ها را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_STAFF,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_STAFF_INVITE]: {
    name: {
      en: 'Invite Branch Staff',
      fa: 'دعوت کارمند به شعبه',
    },
    description: {
      en: 'Allows inviting users to become members of an authorized branch.',
      fa: 'امکان دعوت کاربران برای عضویت در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_STAFF,
    action: PERMISSION_ACTION.INVITE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_STAFF_ADD]: {
    name: {
      en: 'Add Branch Staff',
      fa: 'افزودن مستقیم کارمند به شعبه',
    },
    description: {
      en: 'Allows adding existing active users as active members of an authorized branch.',
      fa: 'امکان افزودن مستقیم کاربران فعال موجود در سیستم به‌عنوان اعضای فعال شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_STAFF,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_STAFF_UPDATE]: {
    name: {
      en: 'Update Branch Staff',
      fa: 'ویرایش اطلاعات کارمند',
    },
    description: {
      en: 'Allows updating employee membership information.',
      fa: 'امکان ویرایش اطلاعات عضویت کارکنان شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_STAFF,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },
  [PERMISSION_CODE.BRANCH_PROFILE_UPDATE]: {
    name: {
      en: 'Update Branch Profile',
      fa: 'ویرایش اطلاعات شعبه',
    },
    description: {
      en: 'Allows updating profile information of an authorized branch.',
      fa: 'امکان ویرایش اطلاعات شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PROFILE,
    action: PERMISSION_ACTION.UPDATE,
    delegable: false,
  },

  [PERMISSION_CODE.BRANCH_STAFF_SUSPEND]: {
    name: {
      en: 'Suspend Branch Staff',
      fa: 'تعلیق دسترسی کارمند',
    },
    description: {
      en: 'Allows suspending or reactivating employee membership in a branch.',
      fa: 'امکان تعلیق یا فعال‌سازی مجدد عضویت کارمند در شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_STAFF,
    action: PERMISSION_ACTION.SUSPEND,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_STAFF_REMOVE]: {
    name: {
      en: 'Remove Branch Staff',
      fa: 'لغو عضویت کارمند در شعبه',
    },
    description: {
      en: 'Allows removing an employee from a branch.',
      fa: 'امکان لغو عضویت کارمند در شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_STAFF,
    action: PERMISSION_ACTION.REMOVE,
    delegable: true,
  },

  // ----------------------------------------------------------
  // BRANCH - ROLES
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_ROLES_ASSIGN]: {
    name: {
      en: 'Assign Branch Roles',
      fa: 'تخصیص نقش شعبه',
    },
    description: {
      en: 'Allows assigning authorized roles to branch members.',
      fa: 'امکان تخصیص نقش‌های مجاز به اعضای شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_ROLES,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  // ----------------------------------------------------------
  // BRANCH - MENU-CATEGORY
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_CREATE]: {
    name: {
      en: 'Create Branch Menu Category',
      fa: 'ایجاد دسته‌بندی منوی شعبه',
    },
    description: {
      en: 'Allows creating menu categories within an assigned branch.',
      fa: 'امکان ایجاد دسته‌بندی منو در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_UPDATE]: {
    name: {
      en: 'Update Branch Menu Category',
      fa: 'ویرایش دسته‌بندی منوی شعبه',
    },
    description: {
      en: 'Allows updating menu category details within an assigned branch.',
      fa: 'امکان ویرایش اطلاعات دسته‌بندی‌های منو در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_STATUS_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Category Status',
      fa: 'مدیریت وضعیت دسته‌بندی منوی شعبه',
    },
    description: {
      en: 'Allows activating and deactivating menu categories within an assigned branch.',
      fa: 'امکان فعال‌سازی و غیرفعال‌سازی دسته‌بندی‌های منو در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_ARCHIVE]: {
    name: {
      en: 'Archive Branch Menu Category',
      fa: 'بایگانی دسته‌بندی منوی شعبه',
    },
    description: {
      en: 'Allows archiving menu categories within an assigned branch.',
      fa: 'امکان بایگانی دسته‌بندی‌های منو در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.ARCHIVE,
    delegable: false,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_RESTORE]: {
    name: {
      en: 'Restore Branch Menu Category',
      fa: 'بازیابی دسته‌بندی منوی شعبه',
    },
    description: {
      en: 'Allows restoring archived menu categories within an assigned branch.',
      fa: 'امکان بازیابی دسته‌بندی‌های بایگانی‌شده منو در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.RESTORE,
    delegable: false,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_READ]: {
    name: {
      en: 'View Branch Menu Categories',
      fa: 'مشاهده دسته‌بندی‌های منوی شعبه',
    },
    description: {
      en: 'Allows viewing menu categories within an authorized branch.',
      fa: 'امکان مشاهده دسته‌بندی‌های منوی شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  // ----------------------------------------------------------
  // BRANCH - MENU ITEM
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_CREATE]: {
    name: {
      en: 'Create Branch Menu Item',
      fa: 'ایجاد آیتم منوی شعبه',
    },
    description: {
      en: 'Allows creating menu items within an authorized branch.',
      fa: 'امکان ایجاد آیتم منو در شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_UPDATE]: {
    name: {
      en: 'Update Branch Menu Item',
      fa: 'ویرایش آیتم منوی شعبه',
    },
    description: {
      en: 'Allows updating menu items owned by an authorized branch.',
      fa: 'امکان ویرایش آیتم‌های متعلق به شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_BASE_PRICE_CHANGE]: {
    name: {
      en: 'Change Branch Menu Item Base Price',
      fa: 'تغییر قیمت پایه آیتم منوی شعبه',
    },
    description: {
      en: 'Allows changing the base price of menu items owned by an authorized branch.',
      fa: 'امکان تغییر قیمت پایه آیتم‌های متعلق به شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.UPDATE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_STATUS_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Status',
      fa: 'مدیریت وضعیت آیتم منوی شعبه',
    },
    description: {
      en: 'Allows managing the status of menu items owned by an authorized branch.',
      fa: 'امکان مدیریت وضعیت آیتم‌های متعلق به شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_ARCHIVE]: {
    name: {
      en: 'Archive Branch Menu Item',
      fa: 'بایگانی آیتم منوی شعبه',
    },
    description: {
      en: 'Allows archiving menu items owned by an authorized branch.',
      fa: 'امکان بایگانی آیتم‌های متعلق به شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.ARCHIVE,
    delegable: false,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_RESTORE]: {
    name: {
      en: 'Restore Branch Menu Item',
      fa: 'بازیابی آیتم منوی شعبه',
    },
    description: {
      en: 'Allows restoring archived menu items owned by an authorized branch.',
      fa: 'امکان بازیابی آیتم‌های بایگانی‌شده متعلق به شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.RESTORE,
    delegable: false,
  },

  // BRANCH - MENU CATEGORY ASSIGNMENT

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_ASSIGN]: {
    name: {
      en: 'Assign Menu Categories to Branch',
      fa: 'تخصیص دسته‌بندی‌های منو به شعبه',
    },
    description: {
      en: 'Allows assigning existing menu categories to the authorized branch menu.',
      fa: 'امکان تخصیص دسته‌بندی‌های موجود منو به منوی همین شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_VISIBILITY_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Category Visibility',
      fa: 'مدیریت وضعیت نمایش دسته‌بندی در شعبه',
    },
    description: {
      en: 'Allows managing the visibility of menu category assignments in the authorized branch.',
      fa: 'امکان مدیریت وضعیت نمایش دسته‌بندی‌های تخصیص‌یافته به همین شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_CATEGORIES_DISPLAY_ORDER_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Category Display Order',
      fa: 'مدیریت ترتیب نمایش دسته‌بندی‌ها در شعبه',
    },
    description: {
      en: 'Allows changing the display order of menu category assignments in the authorized branch.',
      fa: 'امکان تغییر ترتیب نمایش دسته‌بندی‌های تخصیص‌یافته به همین شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  // ----------------------------------------------------------
  // BRANCH - MENU ITEM ASSIGNMENT
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_ASSIGN]: {
    name: {
      en: 'Assign Menu Items to Branch',
      fa: 'تخصیص آیتم‌های منو به شعبه',
    },
    description: {
      en: 'Allows assigning existing menu items to the authorized branch menu.',
      fa: 'امکان تخصیص آیتم‌های موجود منو به منوی همین شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },
  [PERMISSION_CODE.BRANCH_MENU_ITEMS_READ]: {
    name: {
      en: 'View Branch Menu Items',
      fa: 'مشاهده آیتم‌های منوی شعبه',
    },
    description: {
      en: 'Allows viewing menu items owned by an authorized branch.',
      fa: 'امکان مشاهده آیتم‌های متعلق به شعبه‌های مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEMS_PRICE_OVERRIDE_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Price Overrides',
      fa: 'مدیریت قیمت اختصاصی آیتم‌های منوی شعبه',
    },
    description: {
      en: 'Allows managing price overrides for menu items assigned to the authorized branch.',
      fa: 'امکان مدیریت قیمت اختصاصی آیتم‌های تخصیص‌یافته به همین شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },
  [PERMISSION_CODE.BRANCH_MENU_ITEMS_AVAILABILITY_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Availability',
      fa: 'مدیریت وضعیت موجودی آیتم‌های منوی شعبه',
    },
    description: {
      en: 'Allows managing the availability of menu items assigned to the authorized branch.',
      fa: 'امکان مدیریت وضعیت در دسترس بودن آیتم‌های تخصیص‌یافته به همین شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEMS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },
  // ---------------------------------------------------------
  // Branch - Branch Menu Item Category Assignment
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_MENU_ITEM_CATEGORIES_ASSIGN]: {
    name: {
      en: 'Assign Menu Items to Branch Menu Categories',
      fa: 'تخصیص آیتم‌های منو به دسته‌بندی‌های شعبه',
    },
    description: {
      en: 'Allows assigning menu items to menu categories within the authorized branch.',
      fa: 'امکان تخصیص آیتم‌های منوی شعبه به دسته‌بندی‌های منوی همان شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEM_CATEGORIES,
    action: PERMISSION_ACTION.ASSIGN,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEM_CATEGORIES_DISPLAY_ORDER_MANAGE]: {
    name: {
      en: 'Manage Branch Menu Item Category Display Order',
      fa: 'مدیریت ترتیب نمایش آیتم‌ها در دسته‌بندی‌های شعبه',
    },
    description: {
      en: 'Allows changing the display order of menu items within menu categories of the authorized branch.',
      fa: 'امکان تغییر ترتیب نمایش آیتم‌های منو در دسته‌بندی‌های منوی شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEM_CATEGORIES,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_MENU_ITEM_CATEGORIES_REMOVE]: {
    name: {
      en: 'Remove Menu Items from Branch Menu Categories',
      fa: 'حذف آیتم‌های منو از دسته‌بندی‌های شعبه',
    },
    description: {
      en: 'Allows removing menu item assignments from menu categories within the authorized branch.',
      fa: 'امکان حذف اتصال آیتم‌های منوی شعبه به دسته‌بندی‌های منوی همان شعبه را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_MENU_ITEM_CATEGORIES,
    action: PERMISSION_ACTION.REMOVE,
    delegable: true,
  },

  // ---------------------------------------------------------
  // Organization & Branch - Pricing Policy
  // ---------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_PRICING_POLICY_READ]: {
    name: {
      en: 'View Branch Pricing Policies',
      fa: 'مشاهده سیاست‌های قیمت‌گذاری شعب',
    },
    description: {
      en: 'Allows viewing branch pricing policies, tax rules, and additional charges across the organization.',
      fa: 'امکان مشاهده سیاست‌های قیمت‌گذاری، نرخ مالیات و هزینه‌های جانبی شعب سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PRICING_POLICY,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_PRICING_POLICY_MANAGE]: {
    name: {
      en: 'Manage Branch Pricing Policies',
      fa: 'مدیریت سیاست‌های قیمت‌گذاری شعب',
    },
    description: {
      en: 'Allows configuring branch tax rates, rounding modes, and additional charge rules across the organization.',
      fa: 'امکان تنظیم نرخ مالیات، روش گردکردن و هزینه‌های جانبی شعب سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PRICING_POLICY,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_PRICING_POLICY_READ]: {
    name: {
      en: 'View Branch Pricing Policy',
      fa: 'مشاهده سیاست قیمت‌گذاری شعبه',
    },
    description: {
      en: 'Allows viewing the pricing policy, tax rules, and additional charges of an authorized branch.',
      fa: 'امکان مشاهده سیاست قیمت‌گذاری، نرخ مالیات و هزینه‌های جانبی شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PRICING_POLICY,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_PRICING_POLICY_MANAGE]: {
    name: {
      en: 'Manage Branch Pricing Policy',
      fa: 'مدیریت سیاست قیمت‌گذاری شعبه',
    },
    description: {
      en: 'Allows configuring tax rate, rounding mode, and additional charge rules for an authorized branch.',
      fa: 'امکان تنظیم نرخ مالیات، روش گردکردن و هزینه‌های جانبی شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PRICING_POLICY,
    action: PERMISSION_ACTION.MANAGE,
    delegable: false,
  },

  // ---------------------------------------------------------
  // Organization & Branch - Campaigns, Promotions & Coupons
  // ---------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_CAMPAIGNS_READ]: {
    name: {
      en: 'View Organization Campaigns',
      fa: 'مشاهده کمپین‌های سازمان',
    },
    description: {
      en: 'Allows viewing marketing campaigns within the organization.',
      fa: 'امکان مشاهده کمپین‌های بازاریابی در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_CAMPAIGNS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_CAMPAIGNS_MANAGE]: {
    name: {
      en: 'Manage Organization Campaigns',
      fa: 'مدیریت کمپین‌های سازمان',
    },
    description: {
      en: 'Allows creating, updating, enabling, pausing, and archiving marketing campaigns within the organization.',
      fa: 'امکان ایجاد، ویرایش، فعال‌سازی، توقف و بایگانی کمپین‌های بازاریابی در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_CAMPAIGNS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_PROMOTIONS_READ]: {
    name: {
      en: 'View Organization Promotions',
      fa: 'مشاهده پروموشن‌های سازمان',
    },
    description: {
      en: 'Allows viewing promotions and campaign assignments within the organization.',
      fa: 'امکان مشاهده پروموشن‌ها و عضویت کمپین‌ها در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PROMOTIONS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_PROMOTIONS_MANAGE]: {
    name: {
      en: 'Manage Organization Promotions',
      fa: 'مدیریت پروموشن‌های سازمان',
    },
    description: {
      en: 'Allows creating, updating, enabling, pausing, archiving, and linking promotions within the organization.',
      fa: 'امکان ایجاد، ویرایش، فعال‌سازی، توقف، بایگانی و اتصال پروموشن‌ها در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PROMOTIONS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_COUPONS_READ]: {
    name: {
      en: 'View Organization Coupons',
      fa: 'مشاهده کدهای تخفیف سازمان',
    },
    description: {
      en: 'Allows viewing coupon codes and usage summaries within the organization.',
      fa: 'امکان مشاهده کدهای تخفیف و گزارش مصرف آن‌ها در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_COUPONS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_COUPONS_MANAGE]: {
    name: {
      en: 'Manage Organization Coupons',
      fa: 'مدیریت کدهای تخفیف سازمان',
    },
    description: {
      en: 'Allows creating, updating, enabling, pausing, and archiving coupon codes within the organization.',
      fa: 'امکان ایجاد، ویرایش، فعال‌سازی، توقف و بایگانی کدهای تخفیف در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_COUPONS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_CAMPAIGNS_READ]: {
    name: {
      en: 'View Branch Campaigns',
      fa: 'مشاهده کمپین‌های شعبه',
    },
    description: {
      en: 'Allows viewing branch-owned marketing campaigns in an authorized branch.',
      fa: 'امکان مشاهده کمپین‌های بازاریابی متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_CAMPAIGNS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_CAMPAIGNS_MANAGE]: {
    name: {
      en: 'Manage Branch Campaigns',
      fa: 'مدیریت کمپین‌های شعبه',
    },
    description: {
      en: 'Allows creating, updating, enabling, pausing, and archiving marketing campaigns owned by an authorized branch.',
      fa: 'امکان ایجاد، ویرایش، فعال‌سازی، توقف و بایگانی کمپین‌های متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_CAMPAIGNS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_PROMOTIONS_READ]: {
    name: {
      en: 'View Branch Promotions',
      fa: 'مشاهده پروموشن‌های شعبه',
    },
    description: {
      en: 'Allows viewing branch-owned promotions in an authorized branch.',
      fa: 'امکان مشاهده پروموشن‌های متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PROMOTIONS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_PROMOTIONS_MANAGE]: {
    name: {
      en: 'Manage Branch Promotions',
      fa: 'مدیریت پروموشن‌های شعبه',
    },
    description: {
      en: 'Allows creating, updating, enabling, pausing, archiving, and linking promotions owned by an authorized branch.',
      fa: 'امکان ایجاد، ویرایش، فعال‌سازی، توقف، بایگانی و اتصال پروموشن‌های متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PROMOTIONS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_COUPONS_READ]: {
    name: {
      en: 'View Branch Coupons',
      fa: 'مشاهده کدهای تخفیف شعبه',
    },
    description: {
      en: 'Allows viewing branch-owned coupon codes and usage summaries in an authorized branch.',
      fa: 'امکان مشاهده کدهای تخفیف و گزارش مصرف متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_COUPONS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_COUPONS_MANAGE]: {
    name: {
      en: 'Manage Branch Coupons',
      fa: 'مدیریت کدهای تخفیف شعبه',
    },
    description: {
      en: 'Allows creating, updating, enabling, pausing, and archiving coupon codes owned by an authorized branch.',
      fa: 'امکان ایجاد، ویرایش، فعال‌سازی، توقف و بایگانی کدهای تخفیف متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_COUPONS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_ORDERS_READ]: {
    name: {
      en: 'View Organization Orders',
      fa: 'مشاهده سفارش‌های سازمان',
    },
    description: {
      en: 'Allows viewing customer orders across the organization.',
      fa: 'امکان مشاهده سفارش‌های مشتریان در سطح سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ORDERS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_ORDERS_MANAGE]: {
    name: {
      en: 'Manage Organization Orders',
      fa: 'مدیریت سفارش‌های سازمان',
    },
    description: {
      en: 'Allows confirming, preparing, completing, and cancelling orders across branches in the organization.',
      fa: 'امکان تایید، آماده‌سازی، تکمیل و لغو سفارش‌ها در شعب سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_ORDERS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_ORDERS_READ]: {
    name: {
      en: 'View Branch Orders',
      fa: 'مشاهده سفارش‌های شعبه',
    },
    description: {
      en: 'Allows viewing orders belonging to an authorized branch.',
      fa: 'امکان مشاهده سفارش‌های متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_ORDERS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_ORDERS_MANAGE]: {
    name: {
      en: 'Manage Branch Orders',
      fa: 'مدیریت سفارش‌های شعبه',
    },
    description: {
      en: 'Allows confirming, preparing, completing, and cancelling orders belonging to an authorized branch.',
      fa: 'امکان تایید، آماده‌سازی، تکمیل و لغو سفارش‌های متعلق به شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_ORDERS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  // ----------------------------------------------------------
  // ORGANIZATION - PAYMENTS & REFUNDS
  // ----------------------------------------------------------

  [PERMISSION_CODE.ORGANIZATION_PAYMENTS_READ]: {
    name: {
      en: 'View Organization Payments',
      fa: 'مشاهده پرداخت‌های سازمان',
    },
    description: {
      en: 'Allows viewing payments, attempts, refunds, merchant accounts, and routing policies across the organization.',
      fa: 'امکان مشاهده پرداخت‌ها، تلاش‌های پرداخت، استردادها، حساب‌های پذیرنده و سیاست‌های مسیریابی سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PAYMENTS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_PAYMENTS_MANAGE]: {
    name: {
      en: 'Manage Organization Payments',
      fa: 'مدیریت پرداخت‌های سازمان',
    },
    description: {
      en: 'Allows managing organization-owned merchant accounts, organization payment routing policies, and payment reconciliation.',
      fa: 'امکان مدیریت حساب‌های پذیرنده سازمان، سیاست‌های مسیریابی پرداخت سازمان و مغایرت‌گیری را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PAYMENTS,
    action: PERMISSION_ACTION.MANAGE,
    delegable: false,
  },

  [PERMISSION_CODE.ORGANIZATION_PAYMENTS_REFUNDS_REQUEST]: {
    name: {
      en: 'Request Organization Refund',
      fa: 'ثبت درخواست استرداد وجه سازمان',
    },
    description: {
      en: 'Allows requesting full or partial refunds for settled orders within the organization.',
      fa: 'امکان ثبت درخواست استرداد کامل یا جزئی برای سفارش‌های تسویه‌شده سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PAYMENTS_REFUNDS,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },

  [PERMISSION_CODE.ORGANIZATION_PAYMENTS_REFUNDS_APPROVE]: {
    name: {
      en: 'Approve Organization Refund',
      fa: 'تایید استرداد وجه سازمان',
    },
    description: {
      en: 'Allows approving, rejecting, executing, retrying, and completing manual refunds for settled orders in the organization.',
      fa: 'امکان تایید، رد، اجرا، تلاش مجدد و تکمیل دستی استرداد وجه برای سفارش‌های سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.ORGANIZATION,
    resource: PERMISSION_RESOURCE.ORGANIZATION_PAYMENTS_REFUNDS,
    action: PERMISSION_ACTION.APPROVE,
    delegable: false,
  },

  // ----------------------------------------------------------
  // BRANCH - PAYMENTS & REFUNDS
  // ----------------------------------------------------------

  [PERMISSION_CODE.BRANCH_PAYMENTS_READ]: {
    name: {
      en: 'View Branch Payments',
      fa: 'مشاهده پرداخت‌های شعبه',
    },
    description: {
      en: 'Allows viewing payments, attempts, refunds, and effective routing configuration for an authorized branch.',
      fa: 'امکان مشاهده پرداخت‌ها، تلاش‌های پرداخت، استردادها و پیکربندی موثر مسیریابی شعبه مجاز را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PAYMENTS,
    action: PERMISSION_ACTION.READ,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_PAYMENTS_ROUTING_MANAGE]: {
    name: {
      en: 'Manage Branch Payment Routing',
      fa: 'مدیریت مسیریابی پرداخت شعبه',
    },
    description: {
      en: 'Allows configuring branch INHERIT/OVERRIDE routing referencing eligible organization-owned merchant accounts.',
      fa: 'امکان تنظیم سیاست مسیریابی شعبه با حالت وراثت یا بازنویسی از حساب‌های پذیرنده مجاز سازمان را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PAYMENTS_ROUTING,
    action: PERMISSION_ACTION.MANAGE,
    delegable: true,
  },

  [PERMISSION_CODE.BRANCH_PAYMENTS_REFUNDS_REQUEST]: {
    name: {
      en: 'Request Branch Refund',
      fa: 'ثبت درخواست استرداد وجه شعبه',
    },
    description: {
      en: 'Allows requesting full or partial refunds for settled orders in an authorized branch without approval authority.',
      fa: 'امکان ثبت درخواست استرداد کامل یا جزئی برای سفارش‌های تسویه‌شده شعبه مجاز بدون اختیار تایید را فراهم می‌کند.',
    },
    resourceLevel: PERMISSION_RESOURCE_LEVEL.BRANCH,
    resource: PERMISSION_RESOURCE.BRANCH_PAYMENTS_REFUNDS,
    action: PERMISSION_ACTION.CREATE,
    delegable: true,
  },
} as const satisfies Record<PermissionCode, PermissionMetadata>;
