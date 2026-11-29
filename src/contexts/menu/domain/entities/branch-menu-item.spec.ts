import { describe, expect, it } from 'vitest';
import { BranchMenuItem } from './branch-menu-item.js';
import { InvalidBranchMenuItemDataError } from '../errors/invalid-branch-menu-item.error.js';
import type { ReconstituteBranchMenuItemInput } from './branch-menu-item.js';

function createReconstituteInput(
  overrides: Partial<ReconstituteBranchMenuItemInput> = {},
): ReconstituteBranchMenuItemInput {
  return {
    id: 'branch-menu-item-1',
    organizationId: 'organization-1',
    branchId: 'branch-1',
    menuItemId: 'menu-item-1',
    priceOverrideInToman: 180_000,
    status: 'ACTIVE',
    availability: 'AVAILABLE',
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

describe('BranchMenuItem', () => {
  describe('create', () => {
    it('should create a branch menu item with the provided properties', () => {
      // Arrange

      const input = {
        id: 'branch-menu-item-1',
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
        priceOverrideInToman: 180_000,
      };

      // Act

      const branchMenuItem = BranchMenuItem.create(input);

      // Assert

      expect(branchMenuItem).toBeInstanceOf(BranchMenuItem);
      expect(branchMenuItem.id).toBe('branch-menu-item-1');
      expect(branchMenuItem.organizationId).toBe('organization-1');
      expect(branchMenuItem.branchId).toBe('branch-1');
      expect(branchMenuItem.menuItemId).toBe('menu-item-1');
      expect(branchMenuItem.priceOverride?.value).toBe(180_000);
      expect(branchMenuItem.status).toBe('ACTIVE');
      expect(branchMenuItem.availability).toBe('AVAILABLE');
    });

    it('should generate an ID when no ID is provided', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      };

      // Act

      const branchMenuItem = BranchMenuItem.create(input);

      // Assert

      expect(branchMenuItem.id).toBeTruthy();
      expect(branchMenuItem.id.length).toBeGreaterThan(0);
    });

    it('should normalize identifier properties', () => {
      // Arrange

      const input = {
        id: ' branch-menu-item-1 ',
        organizationId: ' organization-1 ',
        branchId: ' branch-1 ',
        menuItemId: ' menu-item-1 ',
      };

      // Act

      const branchMenuItem = BranchMenuItem.create(input);

      // Assert

      expect(branchMenuItem.id).toBe('branch-menu-item-1');
      expect(branchMenuItem.organizationId).toBe('organization-1');
      expect(branchMenuItem.branchId).toBe('branch-1');
      expect(branchMenuItem.menuItemId).toBe('menu-item-1');
    });

    it('should create a branch menu item without a price override by default', () => {
      // Arrange & Act

      const branchMenuItem = BranchMenuItem.create({
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      });

      // Assert

      expect(branchMenuItem.priceOverride).toBeNull();
    });

    it('should accept null as price override', () => {
      // Arrange & Act

      const branchMenuItem = BranchMenuItem.create({
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
        priceOverrideInToman: null,
      });

      // Assert

      expect(branchMenuItem.priceOverride).toBeNull();
    });

    it('should initialize status as ACTIVE', () => {
      // Arrange & Act

      const branchMenuItem = BranchMenuItem.create({
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      });

      // Assert

      expect(branchMenuItem.status).toBe('ACTIVE');
      expect(branchMenuItem.isActive()).toBe(true);
      expect(branchMenuItem.isInactive()).toBe(false);
    });

    it('should initialize availability as AVAILABLE', () => {
      // Arrange & Act

      const branchMenuItem = BranchMenuItem.create({
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      });

      // Assert

      expect(branchMenuItem.availability).toBe('AVAILABLE');
      expect(branchMenuItem.isAvailable()).toBe(true);
      expect(branchMenuItem.isUnavailable()).toBe(false);
    });

    it('should initialize createdAt and updatedAt with the same timestamp', () => {
      // Arrange & Act

      const branchMenuItem = BranchMenuItem.create({
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      });

      // Assert

      expect(branchMenuItem.createdAt).toEqual(branchMenuItem.updatedAt);
    });

    it('should throw an error when the provided ID is empty', () => {
      // Arrange

      const input = {
        id: '   ',
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      };

      // Act & Assert

      expect(() => BranchMenuItem.create(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = {
        organizationId: '   ',
        branchId: 'branch-1',
        menuItemId: 'menu-item-1',
      };

      // Act & Assert

      expect(() => BranchMenuItem.create(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when branch ID is empty', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        branchId: '   ',
        menuItemId: 'menu-item-1',
      };

      // Act & Assert

      expect(() => BranchMenuItem.create(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when menu item ID is empty', () => {
      // Arrange

      const input = {
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuItemId: '   ',
      };

      // Act & Assert

      expect(() => BranchMenuItem.create(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when price override is invalid', () => {
      // Arrange

      const invalidPrices = [0, -100, 1.5, Number.MAX_SAFE_INTEGER + 1];

      // Act & Assert

      for (const price of invalidPrices) {
        expect(() =>
          BranchMenuItem.create({
            organizationId: 'organization-1',
            branchId: 'branch-1',
            menuItemId: 'menu-item-1',
            priceOverrideInToman: price,
          }),
        ).toThrow();
      }
    });
  });

  describe('reconstitute', () => {
    it('should reconstitute a branch menu item with its persisted properties', () => {
      // Arrange

      const input = createReconstituteInput();

      // Act

      const branchMenuItem = BranchMenuItem.reconstitute(input);

      // Assert

      expect(branchMenuItem).toBeInstanceOf(BranchMenuItem);
      expect(branchMenuItem.id).toBe(input.id);
      expect(branchMenuItem.organizationId).toBe(input.organizationId);
      expect(branchMenuItem.branchId).toBe(input.branchId);
      expect(branchMenuItem.menuItemId).toBe(input.menuItemId);
      expect(branchMenuItem.priceOverride?.value).toBe(180_000);
      expect(branchMenuItem.status).toBe('ACTIVE');
      expect(branchMenuItem.availability).toBe('AVAILABLE');
      expect(branchMenuItem.createdAt).toEqual(input.createdAt);
      expect(branchMenuItem.updatedAt).toEqual(input.updatedAt);
    });

    it('should reconstitute a branch menu item without price override', () => {
      // Arrange

      const input = createReconstituteInput({
        priceOverrideInToman: null,
      });

      // Act

      const branchMenuItem = BranchMenuItem.reconstitute(input);

      // Assert

      expect(branchMenuItem.priceOverride).toBeNull();
    });

    it('should preserve INACTIVE status when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'INACTIVE',
      });

      // Act

      const branchMenuItem = BranchMenuItem.reconstitute(input);

      // Assert

      expect(branchMenuItem.status).toBe('INACTIVE');
      expect(branchMenuItem.isInactive()).toBe(true);
      expect(branchMenuItem.isActive()).toBe(false);
    });

    it('should preserve UNAVAILABLE state when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        availability: 'UNAVAILABLE',
      });

      // Act

      const branchMenuItem = BranchMenuItem.reconstitute(input);

      // Assert

      expect(branchMenuItem.availability).toBe('UNAVAILABLE');
      expect(branchMenuItem.isUnavailable()).toBe(true);
      expect(branchMenuItem.isAvailable()).toBe(false);
    });

    it('should preserve both INACTIVE and UNAVAILABLE states', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'INACTIVE',
        availability: 'UNAVAILABLE',
      });

      // Act

      const branchMenuItem = BranchMenuItem.reconstitute(input);

      // Assert

      expect(branchMenuItem.isInactive()).toBe(true);
      expect(branchMenuItem.isUnavailable()).toBe(true);
    });

    it('should normalize identifier properties', () => {
      // Arrange

      const input = createReconstituteInput({
        id: ' branch-menu-item-1 ',
        organizationId: ' organization-1 ',
        branchId: ' branch-1 ',
        menuItemId: ' menu-item-1 ',
      });

      // Act

      const branchMenuItem = BranchMenuItem.reconstitute(input);

      // Assert

      expect(branchMenuItem.id).toBe('branch-menu-item-1');
      expect(branchMenuItem.organizationId).toBe('organization-1');
      expect(branchMenuItem.branchId).toBe('branch-1');
      expect(branchMenuItem.menuItemId).toBe('menu-item-1');
    });

    it('should throw an error when ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when branch ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        branchId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when menu item ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        menuItemId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when price override is invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        priceOverrideInToman: 0,
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow();
    });

    it('should throw an error when status is invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        status: 'INVALID' as ReconstituteBranchMenuItemInput['status'],
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when availability is invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        availability:
          'INVALID' as ReconstituteBranchMenuItemInput['availability'],
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when timestamps are invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('invalid'),
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should throw an error when creation date is later than update date', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('2026-01-03T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
      });

      // Act & Assert

      expect(() => BranchMenuItem.reconstitute(input)).toThrow(
        InvalidBranchMenuItemDataError,
      );
    });

    it('should protect its internal timestamps from external mutation', () => {
      // Arrange

      const input = createReconstituteInput();
      const branchMenuItem = BranchMenuItem.reconstitute(input);

      const originalCreatedAt = branchMenuItem.createdAt;
      const originalUpdatedAt = branchMenuItem.updatedAt;

      // Act

      input.createdAt.setFullYear(2030);
      branchMenuItem.createdAt.setFullYear(2040);
      branchMenuItem.updatedAt.setFullYear(2040);

      // Assert

      expect(branchMenuItem.createdAt).toEqual(originalCreatedAt);
      expect(branchMenuItem.updatedAt).toEqual(originalUpdatedAt);
    });
  });
});
