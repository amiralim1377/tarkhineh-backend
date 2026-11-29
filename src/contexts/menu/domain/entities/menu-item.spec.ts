import { describe, expect, it } from 'vitest';
import { MenuItem } from '../../../../../src/contexts/menu/domain/entities/menu-item.js';
import { InvalidMenuItemDataError } from '../../../../../src/contexts/menu/domain/errors/invalid-menu-item.error.js';
import type { ReconstituteMenuItemInput } from './menu-item.js';

function createReconstituteInput(
  overrides: Partial<ReconstituteMenuItemInput> = {},
): ReconstituteMenuItemInput {
  return {
    id: 'menu-item-1',
    organizationId: 'organization-1',
    ownerBranchId: null,
    nameFa: 'چلوکباب',
    nameEn: 'Chelo Kebab',
    descriptionFa: 'چلوکباب مخصوص',
    descriptionEn: 'Special Chelo Kebab',
    imageId: 'image-1',
    basePriceInToman: 250_000,
    status: 'ACTIVE',
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

describe('MenuItem', () => {
  describe('create', () => {
    it('should create a menu item with the provided properties', () => {
      // Arrange

      const input = {
        id: 'menu-item-1',
        organizationId: 'organization-1',
        nameFa: 'چلوکباب',
        nameEn: 'Chelo Kebab',
        descriptionFa: 'چلوکباب مخصوص',
        descriptionEn: 'Special Chelo Kebab',
        imageId: 'image-1',
        basePriceInToman: 250_000,
      };

      // Act

      const menuItem = MenuItem.create(input);

      // Assert

      expect(menuItem).toBeInstanceOf(MenuItem);
      expect(menuItem.id).toBe('menu-item-1');
      expect(menuItem.organizationId).toBe('organization-1');
      expect(menuItem.ownerBranchId).toBeNull();
      expect(menuItem.nameFa).toBe('چلوکباب');
      expect(menuItem.nameEn).toBe('Chelo Kebab');
      expect(menuItem.descriptionFa).toBe('چلوکباب مخصوص');
      expect(menuItem.descriptionEn).toBe('Special Chelo Kebab');
      expect(menuItem.imageId).toBe('image-1');
      expect(menuItem.basePrice.value).toBe(250_000);
      expect(menuItem.status).toBe('DRAFT');
    });

    it('should generate an ID when no ID is provided', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        nameFa: 'چلوکباب',
        basePriceInToman: 250_000,
      };

      // Act

      const menuItem = MenuItem.create(input);

      // Assert

      expect(menuItem.id).toBeTruthy();
      expect(menuItem.id.length).toBeGreaterThan(0);
    });

    it('should normalize text properties', () => {
      // Arrange

      const input = {
        organizationId: ' organization-1 ',
        ownerBranchId: ' branch-1 ',
        nameFa: ' چلوکباب ',
        nameEn: ' Chelo Kebab ',
        descriptionFa: ' توضیحات ',
        descriptionEn: ' Description ',
        imageId: ' image-1 ',
        basePriceInToman: 250_000,
      };

      // Act

      const menuItem = MenuItem.create(input);

      // Assert

      expect(menuItem.organizationId).toBe('organization-1');
      expect(menuItem.ownerBranchId).toBe('branch-1');
      expect(menuItem.nameFa).toBe('چلوکباب');
      expect(menuItem.nameEn).toBe('Chelo Kebab');
      expect(menuItem.descriptionFa).toBe('توضیحات');
      expect(menuItem.descriptionEn).toBe('Description');
      expect(menuItem.imageId).toBe('image-1');
    });

    it('should normalize empty optional text values to null', () => {
      // Arrange & Act

      const menuItem = MenuItem.create({
        organizationId: 'organization-1',
        nameFa: 'چلوکباب',
        nameEn: '   ',
        descriptionFa: '',
        descriptionEn: null,
        imageId: '   ',
        basePriceInToman: 250_000,
      });

      // Assert

      expect(menuItem.nameEn).toBeNull();
      expect(menuItem.descriptionFa).toBeNull();
      expect(menuItem.descriptionEn).toBeNull();
      expect(menuItem.imageId).toBeNull();
    });

    it('should create an organization-owned menu item by default', () => {
      // Arrange & Act

      const menuItem = MenuItem.create({
        organizationId: 'organization-1',
        nameFa: 'چلوکباب',
        basePriceInToman: 250_000,
      });

      // Assert

      expect(menuItem.ownerBranchId).toBeNull();
      expect(menuItem.isOrganizationOwned()).toBe(true);
      expect(menuItem.isBranchOwned()).toBe(false);
    });

    it('should create a branch-owned menu item when ownerBranchId is provided', () => {
      // Arrange & Act

      const menuItem = MenuItem.create({
        organizationId: 'organization-1',
        ownerBranchId: 'branch-1',
        nameFa: 'چلوکباب',
        basePriceInToman: 250_000,
      });

      // Assert

      expect(menuItem.ownerBranchId).toBe('branch-1');
      expect(menuItem.isBranchOwned()).toBe(true);
      expect(menuItem.isOrganizationOwned()).toBe(false);
    });

    it('should throw an error when the provided ID is empty', () => {
      // Arrange

      const input = {
        id: '   ',
        organizationId: 'organization-1',
        nameFa: 'چلوکباب',
        basePriceInToman: 250_000,
      };

      // Act & Assert

      expect(() => MenuItem.create(input)).toThrow(InvalidMenuItemDataError);
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = {
        organizationId: '   ',
        nameFa: 'چلوکباب',
        basePriceInToman: 250_000,
      };

      // Act & Assert

      expect(() => MenuItem.create(input)).toThrow(InvalidMenuItemDataError);
    });

    it('should throw an error when owner branch ID is empty', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        ownerBranchId: '   ',
        nameFa: 'چلوکباب',
        basePriceInToman: 250_000,
      };

      // Act & Assert

      expect(() => MenuItem.create(input)).toThrow(InvalidMenuItemDataError);
    });

    it('should throw an error when Persian name is empty', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        nameFa: '   ',
        basePriceInToman: 250_000,
      };

      // Act & Assert

      expect(() => MenuItem.create(input)).toThrow(InvalidMenuItemDataError);
    });

    it('should reject an invalid base price', () => {
      // Arrange

      const invalidPrices = [0, -100, 1.5, Number.MAX_SAFE_INTEGER + 1];

      // Act & Assert

      for (const price of invalidPrices) {
        expect(() =>
          MenuItem.create({
            organizationId: 'organization-1',
            nameFa: 'چلوکباب',
            basePriceInToman: price,
          }),
        ).toThrow();
      }
    });
  });

  describe('reconstitute', () => {
    it('should reconstitute a menu item with its persisted properties', () => {
      // Arrange

      const input = createReconstituteInput();

      // Act

      const menuItem = MenuItem.reconstitute(input);

      // Assert

      expect(menuItem).toBeInstanceOf(MenuItem);
      expect(menuItem.id).toBe(input.id);
      expect(menuItem.organizationId).toBe(input.organizationId);
      expect(menuItem.ownerBranchId).toBeNull();
      expect(menuItem.nameFa).toBe(input.nameFa);
      expect(menuItem.nameEn).toBe(input.nameEn);
      expect(menuItem.descriptionFa).toBe(input.descriptionFa);
      expect(menuItem.descriptionEn).toBe(input.descriptionEn);
      expect(menuItem.imageId).toBe(input.imageId);
      expect(menuItem.basePrice.value).toBe(input.basePriceInToman);
      expect(menuItem.status).toBe('ACTIVE');
      expect(menuItem.createdAt).toEqual(input.createdAt);
      expect(menuItem.updatedAt).toEqual(input.updatedAt);
    });

    it('should reconstitute a branch-owned menu item', () => {
      // Arrange

      const input = createReconstituteInput({
        ownerBranchId: 'branch-1',
      });

      // Act

      const menuItem = MenuItem.reconstitute(input);

      // Assert

      expect(menuItem.ownerBranchId).toBe('branch-1');
      expect(menuItem.isBranchOwned()).toBe(true);
      expect(menuItem.isOrganizationOwned()).toBe(false);
    });

    it('should normalize text properties', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: ' organization-1 ',
        ownerBranchId: ' branch-1 ',
        nameFa: ' چلوکباب ',
        nameEn: ' Chelo Kebab ',
        descriptionFa: ' توضیحات ',
        descriptionEn: ' Description ',
        imageId: ' image-1 ',
      });

      // Act

      const menuItem = MenuItem.reconstitute(input);

      // Assert

      expect(menuItem.organizationId).toBe('organization-1');
      expect(menuItem.ownerBranchId).toBe('branch-1');
      expect(menuItem.nameFa).toBe('چلوکباب');
      expect(menuItem.nameEn).toBe('Chelo Kebab');
      expect(menuItem.descriptionFa).toBe('توضیحات');
      expect(menuItem.descriptionEn).toBe('Description');
      expect(menuItem.imageId).toBe('image-1');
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

      const menuItem = MenuItem.reconstitute(input);

      // Assert

      expect(menuItem.nameEn).toBeNull();
      expect(menuItem.descriptionFa).toBeNull();
      expect(menuItem.descriptionEn).toBeNull();
      expect(menuItem.imageId).toBeNull();
    });

    it('should throw an error when ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should throw an error when owner branch ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        ownerBranchId: '   ',
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should throw an error when Persian name is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        nameFa: '   ',
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should throw an error when base price is invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        basePriceInToman: 0,
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow();
    });

    it('should throw an error when status is invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'INVALID' as ReconstituteMenuItemInput['status'],
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should throw an error when timestamps are invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('invalid'),
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should throw an error when creation date is later than update date', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('2026-01-03T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
      });

      // Act & Assert

      expect(() => MenuItem.reconstitute(input)).toThrow(
        InvalidMenuItemDataError,
      );
    });

    it('should protect its internal timestamps from external mutation', () => {
      // Arrange

      const input = createReconstituteInput();
      const menuItem = MenuItem.reconstitute(input);

      const originalCreatedAt = menuItem.createdAt;
      const originalUpdatedAt = menuItem.updatedAt;

      // Act

      input.createdAt.setFullYear(2030);
      menuItem.createdAt.setFullYear(2040);
      menuItem.updatedAt.setFullYear(2040);

      // Assert

      expect(menuItem.createdAt).toEqual(originalCreatedAt);
      expect(menuItem.updatedAt).toEqual(originalUpdatedAt);
    });
  });
});
