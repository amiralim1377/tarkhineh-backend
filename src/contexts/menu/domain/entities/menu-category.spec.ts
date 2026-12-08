import { describe, expect, it } from 'vitest';
import { MenuCategory } from './menu-category.js';
import { InvalidMenuCategoryDataError } from '../errors/invalid-menu-category.error.js';
import type { ReconstituteMenuCategoryInput } from './menu-category.js';

function createReconstituteInput(
  overrides: Partial<ReconstituteMenuCategoryInput> = {},
): ReconstituteMenuCategoryInput {
  return {
    id: 'menu-category-1',
    organizationId: 'organization-1',
    ownerBranchId: null,
    nameFa: 'غذاهای ایرانی',
    nameEn: 'Iranian Food',
    descriptionFa: 'انواع غذاهای ایرانی',
    descriptionEn: 'Different kinds of Iranian food',
    imageId: 'image-1',
    status: 'ACTIVE',
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

describe('MenuCategory', () => {
  describe('create', () => {
    it('should create a menu category with the provided properties', () => {
      // Arrange

      const input = {
        id: 'menu-category-1',
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
        nameEn: 'Iranian Food',
        descriptionFa: 'انواع غذاهای ایرانی',
        descriptionEn: 'Different kinds of Iranian food',
        imageId: 'image-1',
      };

      // Act

      const category = MenuCategory.create(input);

      // Assert

      expect(category).toBeInstanceOf(MenuCategory);
      expect(category.id).toBe('menu-category-1');
      expect(category.organizationId).toBe('organization-1');
      expect(category.ownerBranchId).toBeNull();
      expect(category.nameFa).toBe('غذاهای ایرانی');
      expect(category.nameEn).toBe('Iranian Food');
      expect(category.descriptionFa).toBe('انواع غذاهای ایرانی');
      expect(category.descriptionEn).toBe('Different kinds of Iranian food');
      expect(category.imageId).toBe('image-1');
      expect(category.status).toBe('ACTIVE');
    });

    it('should generate an ID when no ID is provided', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
      };

      // Act

      const category = MenuCategory.create(input);

      // Assert

      expect(category.id).toBeTruthy();
      expect(category.id.length).toBeGreaterThan(0);
    });

    it('should initialize createdAt and updatedAt with the same timestamp', () => {
      // Arrange & Act

      const category = MenuCategory.create({
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
      });

      // Assert

      expect(category.createdAt).toEqual(category.updatedAt);
    });

    it('should create a category with ACTIVE status by default', () => {
      // Arrange & Act

      const category = MenuCategory.create({
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
      });

      // Assert

      expect(category.status).toBe('ACTIVE');
      expect(category.isActive()).toBe(true);
      expect(category.isInactive()).toBe(false);
      expect(category.isArchived()).toBe(false);
    });

    it('should normalize text properties', () => {
      // Arrange

      const input = {
        organizationId: ' organization-1 ',
        ownerBranchId: ' branch-1 ',
        nameFa: ' غذاهای ایرانی ',
        nameEn: ' Iranian Food ',
        descriptionFa: ' توضیحات دسته‌بندی ',
        descriptionEn: ' Category Description ',
        imageId: ' image-1 ',
      };

      // Act

      const category = MenuCategory.create(input);

      // Assert

      expect(category.organizationId).toBe('organization-1');
      expect(category.ownerBranchId).toBe('branch-1');
      expect(category.nameFa).toBe('غذاهای ایرانی');
      expect(category.nameEn).toBe('Iranian Food');
      expect(category.descriptionFa).toBe('توضیحات دسته‌بندی');
      expect(category.descriptionEn).toBe('Category Description');
      expect(category.imageId).toBe('image-1');
    });

    it('should normalize empty optional text values to null', () => {
      // Arrange & Act

      const category = MenuCategory.create({
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
        nameEn: '   ',
        descriptionFa: '',
        descriptionEn: null,
        imageId: '   ',
      });

      // Assert

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should create an organization-owned category by default', () => {
      // Arrange & Act

      const category = MenuCategory.create({
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
      });

      // Assert

      expect(category.ownerBranchId).toBeNull();
      expect(category.isOrganizationOwned()).toBe(true);
      expect(category.isBranchOwned()).toBe(false);
    });

    it('should create a branch-owned category when ownerBranchId is provided', () => {
      // Arrange & Act

      const category = MenuCategory.create({
        organizationId: 'organization-1',
        ownerBranchId: 'branch-1',
        nameFa: 'غذاهای ویژه شعبه',
      });

      // Assert

      expect(category.ownerBranchId).toBe('branch-1');
      expect(category.isBranchOwned()).toBe(true);
      expect(category.isOrganizationOwned()).toBe(false);
    });

    it('should throw an error when the provided ID is empty', () => {
      // Arrange

      const input = {
        id: '   ',
        organizationId: 'organization-1',
        nameFa: 'غذاهای ایرانی',
      };

      // Act & Assert

      expect(() => MenuCategory.create(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = {
        organizationId: '   ',
        nameFa: 'غذاهای ایرانی',
      };

      // Act & Assert

      expect(() => MenuCategory.create(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when owner branch ID is empty', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        ownerBranchId: '   ',
        nameFa: 'غذاهای ایرانی',
      };

      // Act & Assert

      expect(() => MenuCategory.create(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when Persian name is empty', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        nameFa: '   ',
      };

      // Act & Assert

      expect(() => MenuCategory.create(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });
  });

  describe('reconstitute', () => {
    it('should reconstitute a menu category with its persisted properties', () => {
      // Arrange

      const input = createReconstituteInput();

      // Act

      const category = MenuCategory.reconstitute(input);

      // Assert

      expect(category).toBeInstanceOf(MenuCategory);
      expect(category.id).toBe(input.id);
      expect(category.organizationId).toBe(input.organizationId);
      expect(category.ownerBranchId).toBeNull();
      expect(category.nameFa).toBe(input.nameFa);
      expect(category.nameEn).toBe(input.nameEn);
      expect(category.descriptionFa).toBe(input.descriptionFa);
      expect(category.descriptionEn).toBe(input.descriptionEn);
      expect(category.imageId).toBe(input.imageId);
      expect(category.status).toBe(input.status);
      expect(category.createdAt).toEqual(input.createdAt);
      expect(category.updatedAt).toEqual(input.updatedAt);
    });

    it('should preserve the archived status when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'ARCHIVED',
      });

      // Act

      const category = MenuCategory.reconstitute(input);

      // Assert

      expect(category.status).toBe('ARCHIVED');
      expect(category.isArchived()).toBe(true);
      expect(category.isActive()).toBe(false);
    });

    it('should preserve the inactive status when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'INACTIVE',
      });

      // Act

      const category = MenuCategory.reconstitute(input);

      // Assert

      expect(category.status).toBe('INACTIVE');
      expect(category.isInactive()).toBe(true);
    });

    it('should reconstitute a branch-owned category', () => {
      // Arrange

      const input = createReconstituteInput({
        ownerBranchId: 'branch-1',
      });

      // Act

      const category = MenuCategory.reconstitute(input);

      // Assert

      expect(category.ownerBranchId).toBe('branch-1');
      expect(category.isBranchOwned()).toBe(true);
      expect(category.isOrganizationOwned()).toBe(false);
    });

    it('should normalize text properties', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: ' organization-1 ',
        ownerBranchId: ' branch-1 ',
        nameFa: ' غذاهای ایرانی ',
        nameEn: ' Iranian Food ',
        descriptionFa: ' توضیحات دسته‌بندی ',
        descriptionEn: ' Category Description ',
        imageId: ' image-1 ',
      });

      // Act

      const category = MenuCategory.reconstitute(input);

      // Assert

      expect(category.organizationId).toBe('organization-1');
      expect(category.ownerBranchId).toBe('branch-1');
      expect(category.nameFa).toBe('غذاهای ایرانی');
      expect(category.nameEn).toBe('Iranian Food');
      expect(category.descriptionFa).toBe('توضیحات دسته‌بندی');
      expect(category.descriptionEn).toBe('Category Description');
      expect(category.imageId).toBe('image-1');
    });

    it('should normalize empty optional text properties to null', () => {
      // Arrange

      const input = createReconstituteInput({
        nameEn: '   ',
        descriptionFa: '',
        descriptionEn: null,
        imageId: '   ',
      });

      // Act

      const category = MenuCategory.reconstitute(input);

      // Assert

      expect(category.nameEn).toBeNull();
      expect(category.descriptionFa).toBeNull();
      expect(category.descriptionEn).toBeNull();
      expect(category.imageId).toBeNull();
    });

    it('should throw an error when ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when owner branch ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        ownerBranchId: '   ',
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when Persian name is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        nameFa: '   ',
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when status is invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'INVALID' as ReconstituteMenuCategoryInput['status'],
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when timestamps are invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('invalid'),
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should throw an error when creation date is later than update date', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('2026-01-03T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
      });

      // Act & Assert

      expect(() => MenuCategory.reconstitute(input)).toThrow(
        InvalidMenuCategoryDataError,
      );
    });

    it('should protect its internal timestamps from external mutation', () => {
      // Arrange

      const input = createReconstituteInput();
      const category = MenuCategory.reconstitute(input);

      const originalCreatedAt = category.createdAt;
      const originalUpdatedAt = category.updatedAt;

      // Act

      input.createdAt.setFullYear(2030);
      category.createdAt.setFullYear(2040);
      category.updatedAt.setFullYear(2040);

      // Assert

      expect(category.createdAt).toEqual(originalCreatedAt);
      expect(category.updatedAt).toEqual(originalUpdatedAt);
    });
  });
});
