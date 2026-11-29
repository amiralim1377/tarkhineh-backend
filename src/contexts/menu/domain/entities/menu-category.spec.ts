import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MenuCategory } from './menu-category.js';
import type {
  CreateMenuCategoryInput,
  ReconstituteMenuCategoryInput,
} from './menu-category.js';
import {
  InvalidMenuCategoryDataError,
  MENU_CATEGORY_CODE,
} from '../errors/invalid-menu-category.error.js';
import type { MenuCategoryDataErrorCode } from '../errors/invalid-menu-category.error.js';
import { MENU_CATEGORY_STATUS } from '../types/menu-category-status.js';

const CATEGORY_ID = 'e200f3ae-4a3a-4692-a4a3-d45553d622c5';
const ORGANIZATION_ID = 'f19524df-8a26-4115-9731-e32a03ad83a5';
const BRANCH_ID = 'b200f3ae-4a3a-4692-a4a3-d45553d622c5';

const FIXED_DATE = new Date('2026-01-01T10:00:00.000Z');
const NEXT_DATE = new Date('2026-01-02T10:00:00.000Z');

const validCreateInput: CreateMenuCategoryInput = {
  id: CATEGORY_ID,
  organizationId: ORGANIZATION_ID,
  nameFa: 'کباب‌ها',
};

const validBranchOwnedCreateInput: CreateMenuCategoryInput = {
  id: CATEGORY_ID,
  organizationId: ORGANIZATION_ID,
  ownerBranchId: BRANCH_ID,
  nameFa: 'غذاهای محلی',
};

const validReconstituteInput: ReconstituteMenuCategoryInput = {
  id: CATEGORY_ID,
  organizationId: ORGANIZATION_ID,
  ownerBranchId: null,
  nameFa: 'کباب‌ها',
  nameEn: 'Kebabs',
  descriptionFa: 'انواع کباب',
  descriptionEn: 'Different types of kebabs',
  imageId: 'image-123',
  status: MENU_CATEGORY_STATUS.ACTIVE,
  createdAt: new Date(FIXED_DATE),
  updatedAt: new Date(FIXED_DATE),
};

const validBranchOwnedReconstituteInput: ReconstituteMenuCategoryInput = {
  ...validReconstituteInput,
  ownerBranchId: BRANCH_ID,
  nameFa: 'غذاهای محلی',
};

function expectInvalidCategoryError(
  action: () => void,
  expectedCode: MenuCategoryDataErrorCode,
): void {
  let thrownError: unknown;

  try {
    action();
  } catch (error) {
    thrownError = error;
  }

  expect(thrownError).toBeInstanceOf(InvalidMenuCategoryDataError);
  expect((thrownError as InvalidMenuCategoryDataError).code).toBe(expectedCode);
}

describe('MenuCategory', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FIXED_DATE);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('create', () => {
    it('should create an organization-owned category successfully', () => {
      const category = MenuCategory.create({ ...validCreateInput });

      expect(category).toBeInstanceOf(MenuCategory);
      expect(category.id).toBe(CATEGORY_ID);
      expect(category.organizationId).toBe(ORGANIZATION_ID);
      expect(category.ownerBranchId).toBeNull();
      expect(category.nameFa).toBe('کباب‌ها');
      expect(category.status).toBe(MENU_CATEGORY_STATUS.ACTIVE);
      expect(category.isOrganizationOwned()).toBe(true);
      expect(category.isBranchOwned()).toBe(false);
    });

    it('should create a branch-owned category successfully', () => {
      const category = MenuCategory.create({
        ...validBranchOwnedCreateInput,
      });

      expect(category).toBeInstanceOf(MenuCategory);
      expect(category.id).toBe(CATEGORY_ID);
      expect(category.organizationId).toBe(ORGANIZATION_ID);
      expect(category.ownerBranchId).toBe(BRANCH_ID);
      expect(category.isOrganizationOwned()).toBe(false);
      expect(category.isBranchOwned()).toBe(true);
    });

    it('should generate an ID when ID is not provided', () => {
      const input: CreateMenuCategoryInput = {
        organizationId: ORGANIZATION_ID,
        nameFa: 'کباب‌ها',
      };

      const category = MenuCategory.create(input);

      expect(category.id).toBeTruthy();
      expect(category.id).toBeTypeOf('string');
    });

    it('should reject an empty provided ID', () => {
      const input = {
        ...validCreateInput,
        id: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.create(input),
        MENU_CATEGORY_CODE.ID_REQUIRED,
      );
    });

    it('should trim the provided ID', () => {
      const input = {
        ...validCreateInput,
        id: `  ${CATEGORY_ID}  `,
      };

      const category = MenuCategory.create(input);

      expect(category.id).toBe(CATEGORY_ID);
    });

    it('should trim organization ID', () => {
      const input = {
        ...validCreateInput,
        organizationId: `  ${ORGANIZATION_ID}  `,
      };

      const category = MenuCategory.create(input);

      expect(category.organizationId).toBe(ORGANIZATION_ID);
    });

    it('should trim owner branch ID', () => {
      const input = {
        ...validBranchOwnedCreateInput,
        ownerBranchId: `  ${BRANCH_ID}  `,
      };

      const category = MenuCategory.create(input);

      expect(category.ownerBranchId).toBe(BRANCH_ID);
    });

    it('should trim Persian name', () => {
      const input = {
        ...validCreateInput,
        nameFa: '  کباب‌ها  ',
      };

      const category = MenuCategory.create(input);

      expect(category.nameFa).toBe('کباب‌ها');
    });

    it('should normalize optional text fields', () => {
      const input = {
        ...validCreateInput,
        nameEn: '  Kebabs  ',
        descriptionFa: '  انواع کباب  ',
        descriptionEn: '  Different types of kebabs  ',
        imageId: '  image-123  ',
      };

      const category = MenuCategory.create(input);

      expect(category.nameEn).toBe('Kebabs');
      expect(category.descriptionFa).toBe('انواع کباب');
      expect(category.descriptionEn).toBe('Different types of kebabs');
      expect(category.imageId).toBe('image-123');
    });

    it('should convert empty optional text fields to null', () => {
      const input = {
        ...validCreateInput,
        nameEn: '   ',
        descriptionFa: '',
        descriptionEn: '   ',
        imageId: '',
      };

      const category = MenuCategory.create(input);

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should use null as default for optional text fields', () => {
      const category = MenuCategory.create({ ...validCreateInput });

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should treat an omitted ownerBranchId as organization ownership', () => {
      const category = MenuCategory.create({ ...validCreateInput });

      expect(category.ownerBranchId).toBeNull();
      expect(category.isOrganizationOwned()).toBe(true);
    });

    it('should treat an explicit null ownerBranchId as organization ownership', () => {
      const input: CreateMenuCategoryInput = {
        ...validCreateInput,
        ownerBranchId: null,
      };

      const category = MenuCategory.create(input);

      expect(category.ownerBranchId).toBeNull();
      expect(category.isOrganizationOwned()).toBe(true);
    });

    it('should reject an empty owner branch ID', () => {
      const input = {
        ...validBranchOwnedCreateInput,
        ownerBranchId: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.create(input),
        MENU_CATEGORY_CODE.OWNER_BRANCH_ID_INVALID,
      );
    });

    it('should use ACTIVE status by default', () => {
      const category = MenuCategory.create({ ...validCreateInput });

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ACTIVE);
      expect(category.isActive()).toBe(true);
    });

    it('should initialize createdAt and updatedAt', () => {
      const category = MenuCategory.create({ ...validCreateInput });

      expect(category.createdAt).toEqual(FIXED_DATE);
      expect(category.updatedAt).toEqual(FIXED_DATE);
    });

    it('should reject an empty organization ID', () => {
      const input = {
        ...validCreateInput,
        organizationId: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.create(input),
        MENU_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
      );
    });

    it('should reject an empty Persian name', () => {
      const input = {
        ...validCreateInput,
        nameFa: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.create(input),
        MENU_CATEGORY_CODE.NAME_FA_REQUIRED,
      );
    });
  });

  describe('reconstitute', () => {
    it('should reconstitute an organization-owned category successfully', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
      });

      expect(category).toBeInstanceOf(MenuCategory);
      expect(category.id).toBe(CATEGORY_ID);
      expect(category.organizationId).toBe(ORGANIZATION_ID);
      expect(category.ownerBranchId).toBeNull();
      expect(category.nameFa).toBe('کباب‌ها');
      expect(category.nameEn).toBe('Kebabs');
      expect(category.descriptionFa).toBe('انواع کباب');
      expect(category.descriptionEn).toBe('Different types of kebabs');
      expect(category.imageId).toBe('image-123');
      expect(category.isOrganizationOwned()).toBe(true);
      expect(category.isBranchOwned()).toBe(false);
    });

    it('should reconstitute a branch-owned category successfully', () => {
      const category = MenuCategory.reconstitute({
        ...validBranchOwnedReconstituteInput,
      });

      expect(category).toBeInstanceOf(MenuCategory);
      expect(category.ownerBranchId).toBe(BRANCH_ID);
      expect(category.isOrganizationOwned()).toBe(false);
      expect(category.isBranchOwned()).toBe(true);
    });

    it('should trim persisted organization ID', () => {
      const input = {
        ...validReconstituteInput,
        organizationId: `  ${ORGANIZATION_ID}  `,
      };

      const category = MenuCategory.reconstitute(input);

      expect(category.organizationId).toBe(ORGANIZATION_ID);
    });

    it('should trim persisted owner branch ID', () => {
      const input = {
        ...validBranchOwnedReconstituteInput,
        ownerBranchId: `  ${BRANCH_ID}  `,
      };

      const category = MenuCategory.reconstitute(input);

      expect(category.ownerBranchId).toBe(BRANCH_ID);
    });

    it('should normalize persisted text fields', () => {
      const input = {
        ...validReconstituteInput,
        nameFa: '  کباب‌ها  ',
        nameEn: '  Kebabs  ',
        descriptionFa: '  انواع کباب  ',
        descriptionEn: '  Different types of kebabs  ',
        imageId: '  image-123  ',
      };

      const category = MenuCategory.reconstitute(input);

      expect(category.nameFa).toBe('کباب‌ها');
      expect(category.nameEn).toBe('Kebabs');
      expect(category.descriptionFa).toBe('انواع کباب');
      expect(category.descriptionEn).toBe('Different types of kebabs');
      expect(category.imageId).toBe('image-123');
    });

    it('should convert empty persisted optional fields to null', () => {
      const input = {
        ...validReconstituteInput,
        nameEn: '   ',
        descriptionFa: '',
        descriptionEn: '   ',
        imageId: '',
      };

      const category = MenuCategory.reconstitute(input);

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should preserve the restored inactive status', () => {
      const input = {
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.INACTIVE,
      };

      const category = MenuCategory.reconstitute(input);

      expect(category.status).toBe(MENU_CATEGORY_STATUS.INACTIVE);
      expect(category.isInactive()).toBe(true);
    });

    it('should reconstitute an archived category', () => {
      const input = {
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.ARCHIVED,
      };

      const category = MenuCategory.reconstitute(input);

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ARCHIVED);
      expect(category.isArchived()).toBe(true);
    });

    it('should preserve creation and update timestamps', () => {
      const createdAt = new Date('2025-12-01T10:00:00.000Z');
      const updatedAt = new Date('2025-12-10T12:00:00.000Z');

      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        createdAt,
        updatedAt,
      });

      expect(category.createdAt).toEqual(createdAt);
      expect(category.updatedAt).toEqual(updatedAt);
    });

    it('should reject an empty ID', () => {
      const input = {
        ...validReconstituteInput,
        id: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.ID_REQUIRED,
      );
    });

    it('should reject an empty organization ID', () => {
      const input = {
        ...validReconstituteInput,
        organizationId: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
      );
    });

    it('should reject an empty owner branch ID', () => {
      const input = {
        ...validReconstituteInput,
        ownerBranchId: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.OWNER_BRANCH_ID_INVALID,
      );
    });

    it('should reject an empty Persian name', () => {
      const input = {
        ...validReconstituteInput,
        nameFa: '   ',
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.NAME_FA_REQUIRED,
      );
    });

    it('should reject an invalid status', () => {
      const input = {
        ...validReconstituteInput,
        status: 'INVALID_STATUS' as ReconstituteMenuCategoryInput['status'],
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.STATUS_INVALID,
      );
    });

    it('should reject an invalid createdAt timestamp', () => {
      const input = {
        ...validReconstituteInput,
        createdAt: new Date('invalid'),
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.TIMESTAMPS_INVALID,
      );
    });

    it('should reject an invalid updatedAt timestamp', () => {
      const input = {
        ...validReconstituteInput,
        updatedAt: new Date('invalid'),
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.TIMESTAMPS_INVALID,
      );
    });

    it('should reject updatedAt earlier than createdAt', () => {
      const input = {
        ...validReconstituteInput,
        createdAt: new Date('2026-01-10T10:00:00.000Z'),
        updatedAt: new Date('2026-01-05T10:00:00.000Z'),
      };

      expectInvalidCategoryError(
        () => MenuCategory.reconstitute(input),
        MENU_CATEGORY_CODE.TIMESTAMPS_INVALID,
      );
    });
  });

  describe('getters', () => {
    it('should return all category properties', () => {
      const category = MenuCategory.reconstitute({
        ...validBranchOwnedReconstituteInput,
      });

      expect(category.id).toBe(CATEGORY_ID);
      expect(category.organizationId).toBe(ORGANIZATION_ID);
      expect(category.ownerBranchId).toBe(BRANCH_ID);
      expect(category.nameFa).toBe('غذاهای محلی');
      expect(category.nameEn).toBe('Kebabs');
      expect(category.descriptionFa).toBe('انواع کباب');
      expect(category.descriptionEn).toBe('Different types of kebabs');
      expect(category.imageId).toBe('image-123');
      expect(category.status).toBe(MENU_CATEGORY_STATUS.ACTIVE);
      expect(category.createdAt).toEqual(FIXED_DATE);
      expect(category.updatedAt).toEqual(FIXED_DATE);
    });

    it('should return null ownerBranchId for organization-owned categories', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      expect(category.ownerBranchId).toBeNull();
    });

    it('should return a copy of createdAt', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const createdAt = category.createdAt;
      createdAt.setFullYear(2000);

      expect(category.createdAt).toEqual(FIXED_DATE);
    });

    it('should return a copy of updatedAt', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const updatedAt = category.updatedAt;
      updatedAt.setFullYear(2000);

      expect(category.updatedAt).toEqual(FIXED_DATE);
    });
  });

  describe('ownership checks', () => {
    it('should identify an organization-owned category', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      expect(category.isOrganizationOwned()).toBe(true);
      expect(category.isBranchOwned()).toBe(false);
    });

    it('should identify a branch-owned category', () => {
      const category = MenuCategory.create({
        ...validBranchOwnedCreateInput,
      });

      expect(category.isOrganizationOwned()).toBe(false);
      expect(category.isBranchOwned()).toBe(true);
    });

    it('should preserve ownership after updating category details', () => {
      const category = MenuCategory.create({
        ...validBranchOwnedCreateInput,
      });

      category.update({
        nameFa: 'غذاهای سنتی',
      });

      expect(category.ownerBranchId).toBe(BRANCH_ID);
      expect(category.isBranchOwned()).toBe(true);
    });
  });

  describe('status checks', () => {
    it('should identify an active category', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      expect(category.isActive()).toBe(true);
      expect(category.isInactive()).toBe(false);
      expect(category.isArchived()).toBe(false);
    });

    it('should identify an inactive category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.INACTIVE,
      });

      expect(category.isActive()).toBe(false);
      expect(category.isInactive()).toBe(true);
      expect(category.isArchived()).toBe(false);
    });

    it('should identify an archived category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.ARCHIVED,
      });

      expect(category.isActive()).toBe(false);
      expect(category.isInactive()).toBe(false);
      expect(category.isArchived()).toBe(true);
    });
  });

  describe('update', () => {
    it('should update all editable category properties', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.update({
        nameFa: 'غذاهای سنتی',
        nameEn: 'Traditional Foods',
        descriptionFa: 'انواع غذاهای سنتی',
        descriptionEn: 'Traditional Iranian foods',
        imageId: 'new-image-123',
      });

      expect(category.nameFa).toBe('غذاهای سنتی');
      expect(category.nameEn).toBe('Traditional Foods');
      expect(category.descriptionFa).toBe('انواع غذاهای سنتی');
      expect(category.descriptionEn).toBe('Traditional Iranian foods');
      expect(category.imageId).toBe('new-image-123');
    });

    it('should update only provided fields', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
      });

      category.update({
        nameFa: 'کباب‌های ایرانی',
      });

      expect(category.nameFa).toBe('کباب‌های ایرانی');
      expect(category.nameEn).toBe('Kebabs');
      expect(category.descriptionFa).toBe('انواع کباب');
      expect(category.descriptionEn).toBe('Different types of kebabs');
      expect(category.imageId).toBe('image-123');
    });

    it('should trim updated text values', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.update({
        nameFa: '  کباب‌های ایرانی  ',
        nameEn: '  Iranian Kebabs  ',
        descriptionFa: '  توضیحات جدید  ',
        descriptionEn: '  New description  ',
        imageId: '  new-image  ',
      });

      expect(category.nameFa).toBe('کباب‌های ایرانی');
      expect(category.nameEn).toBe('Iranian Kebabs');
      expect(category.descriptionFa).toBe('توضیحات جدید');
      expect(category.descriptionEn).toBe('New description');
      expect(category.imageId).toBe('new-image');
    });

    it('should allow clearing nullable fields', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
      });

      category.update({
        nameEn: null,
        descriptionFa: null,
        descriptionEn: null,
        imageId: null,
      });

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should convert empty optional fields to null', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
      });

      category.update({
        nameEn: '   ',
        descriptionFa: '   ',
        descriptionEn: '',
        imageId: '   ',
      });

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should reject an empty Persian name', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousNameFa = category.nameFa;
      const previousUpdatedAt = category.updatedAt;

      expectInvalidCategoryError(
        () =>
          category.update({
            nameFa: '   ',
          }),
        MENU_CATEGORY_CODE.NAME_FA_REQUIRED,
      );

      expect(category.nameFa).toBe(previousNameFa);
      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should not partially update when validation fails', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
      });

      const previousNameFa = category.nameFa;
      const previousNameEn = category.nameEn;
      const previousDescriptionFa = category.descriptionFa;
      const previousImageId = category.imageId;
      const previousUpdatedAt = category.updatedAt;

      expectInvalidCategoryError(
        () =>
          category.update({
            nameFa: '   ',
            nameEn: 'New English Name',
            descriptionFa: 'New description',
            imageId: 'new-image',
          }),
        MENU_CATEGORY_CODE.NAME_FA_REQUIRED,
      );

      expect(category.nameFa).toBe(previousNameFa);
      expect(category.nameEn).toBe(previousNameEn);
      expect(category.descriptionFa).toBe(previousDescriptionFa);
      expect(category.imageId).toBe(previousImageId);
      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should not update updatedAt when no fields are provided', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.update({});

      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should not update updatedAt when values have not changed', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.update({
        nameFa: '  کباب‌ها  ',
        nameEn: null,
      });

      expect(category.nameFa).toBe('کباب‌ها');
      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should update updatedAt when a property changes', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.update({
        nameFa: 'کباب‌های ایرانی',
      });

      expect(category.updatedAt.getTime()).toBeGreaterThan(
        previousUpdatedAt.getTime(),
      );
    });

    it('should not change createdAt during update', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousCreatedAt = category.createdAt;

      vi.setSystemTime(NEXT_DATE);

      category.update({
        nameFa: 'کباب‌های ایرانی',
      });

      expect(category.createdAt).toEqual(previousCreatedAt);
    });

    it('should not change organization ID during update', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.update({
        nameFa: 'کباب‌های ایرانی',
      });

      expect(category.organizationId).toBe(ORGANIZATION_ID);
    });

    it('should preserve owner branch ID during update', () => {
      const category = MenuCategory.create({
        ...validBranchOwnedCreateInput,
      });

      category.update({
        nameFa: 'غذاهای سنتی',
      });

      expect(category.ownerBranchId).toBe(BRANCH_ID);
    });

    it('should reject updating an archived category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.ARCHIVED,
      });

      expectInvalidCategoryError(
        () =>
          category.update({
            nameFa: 'غذاهای جدید',
          }),
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
      );
    });
  });

  describe('activate', () => {
    it('should activate an inactive category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.INACTIVE,
      });

      category.activate();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ACTIVE);
      expect(category.isActive()).toBe(true);
    });

    it('should update updatedAt when activating a category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.INACTIVE,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.activate();

      expect(category.updatedAt.getTime()).toBeGreaterThan(
        previousUpdatedAt.getTime(),
      );
    });

    it('should not update updatedAt when category is already active', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.activate();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ACTIVE);
      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should reject activating an archived category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.ARCHIVED,
      });

      expectInvalidCategoryError(
        () => category.activate(),
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_ACTIVATED,
      );
    });
  });

  describe('deactivate', () => {
    it('should deactivate an active category', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.deactivate();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.INACTIVE);
      expect(category.isInactive()).toBe(true);
    });

    it('should update updatedAt when deactivating a category', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.deactivate();

      expect(category.updatedAt.getTime()).toBeGreaterThan(
        previousUpdatedAt.getTime(),
      );
    });

    it('should not update updatedAt when category is already inactive', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.INACTIVE,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.deactivate();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.INACTIVE);
      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should reject deactivating an archived category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.ARCHIVED,
      });

      expectInvalidCategoryError(
        () => category.deactivate(),
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
      );
    });
  });

  describe('archive', () => {
    it('should archive an active category', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.archive();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ARCHIVED);
      expect(category.isArchived()).toBe(true);
    });

    it('should archive an inactive category', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.INACTIVE,
      });

      category.archive();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ARCHIVED);
    });

    it('should update updatedAt when archiving a category', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.archive();

      expect(category.updatedAt.getTime()).toBeGreaterThan(
        previousUpdatedAt.getTime(),
      );
    });

    it('should not update updatedAt when category is already archived', () => {
      const category = MenuCategory.reconstitute({
        ...validReconstituteInput,
        status: MENU_CATEGORY_STATUS.ARCHIVED,
      });

      const previousUpdatedAt = category.updatedAt;

      vi.setSystemTime(NEXT_DATE);

      category.archive();

      expect(category.status).toBe(MENU_CATEGORY_STATUS.ARCHIVED);
      expect(category.updatedAt).toEqual(previousUpdatedAt);
    });

    it('should prevent updating a category after archiving', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.archive();

      expectInvalidCategoryError(
        () =>
          category.update({
            nameFa: 'غذاهای سنتی',
          }),
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
      );
    });

    it('should prevent deactivating a category after archiving', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.archive();

      expectInvalidCategoryError(
        () => category.deactivate(),
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
      );
    });

    it('should prevent activating a category after archiving', () => {
      const category = MenuCategory.create({
        ...validCreateInput,
      });

      category.archive();

      expectInvalidCategoryError(
        () => category.activate(),
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_ACTIVATED,
      );
    });
  });
});
