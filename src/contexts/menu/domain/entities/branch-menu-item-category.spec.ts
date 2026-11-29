import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchMenuItemCategory } from './branch-menu-item-category.js';
import { InvalidBranchMenuItemCategoryDataError } from '../errors/invalid-branch-menu-item-category.error.js';
import type {
  CreateBranchMenuItemCategoryInput,
  ReconstituteBranchMenuItemCategoryInput,
} from './branch-menu-item-category.js';

function createInput(
  overrides: Partial<CreateBranchMenuItemCategoryInput> = {},
): CreateBranchMenuItemCategoryInput {
  return {
    id: 'branch-menu-item-category-1',
    organizationId: 'organization-1',
    branchId: 'branch-1',
    branchMenuItemId: 'branch-menu-item-1',
    branchMenuCategoryId: 'branch-menu-category-1',
    displayOrder: 2,
    ...overrides,
  };
}

function createReconstituteInput(
  overrides: Partial<ReconstituteBranchMenuItemCategoryInput> = {},
): ReconstituteBranchMenuItemCategoryInput {
  return {
    id: 'branch-menu-item-category-1',
    organizationId: 'organization-1',
    branchId: 'branch-1',
    branchMenuItemId: 'branch-menu-item-1',
    branchMenuCategoryId: 'branch-menu-category-1',
    displayOrder: 2,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

describe('BranchMenuItemCategory', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ============================================================
  // CREATE
  // ============================================================

  describe('create', () => {
    it('should create a branch menu item category with the provided properties', () => {
      // Arrange

      const input = createInput({
        displayOrder: 5,
      });

      // Act

      const assignment = BranchMenuItemCategory.create(input);

      // Assert

      expect(assignment).toBeInstanceOf(BranchMenuItemCategory);
      expect(assignment.id).toBe(input.id);
      expect(assignment.organizationId).toBe(input.organizationId);
      expect(assignment.branchId).toBe(input.branchId);
      expect(assignment.branchMenuItemId).toBe(input.branchMenuItemId);
      expect(assignment.branchMenuCategoryId).toBe(input.branchMenuCategoryId);
      expect(assignment.displayOrder).toBe(5);
    });

    it('should generate an ID when no ID is provided', () => {
      // Arrange

      const input: CreateBranchMenuItemCategoryInput = {
        organizationId: 'organization-1',
        branchId: 'branch-1',
        branchMenuItemId: 'branch-menu-item-1',
        branchMenuCategoryId: 'branch-menu-category-1',
        displayOrder: 2,
      };

      // Act

      const assignment = BranchMenuItemCategory.create(input);

      // Assert

      expect(assignment.id).toBeTruthy();
      expect(assignment.id.length).toBeGreaterThan(0);
    });

    it('should normalize identifier properties', () => {
      // Arrange

      const input = createInput({
        id: ' branch-menu-item-category-1 ',
        organizationId: ' organization-1 ',
        branchId: ' branch-1 ',
        branchMenuItemId: ' branch-menu-item-1 ',
        branchMenuCategoryId: ' branch-menu-category-1 ',
      });

      // Act

      const assignment = BranchMenuItemCategory.create(input);

      // Assert

      expect(assignment.id).toBe('branch-menu-item-category-1');
      expect(assignment.organizationId).toBe('organization-1');
      expect(assignment.branchId).toBe('branch-1');
      expect(assignment.branchMenuItemId).toBe('branch-menu-item-1');
      expect(assignment.branchMenuCategoryId).toBe('branch-menu-category-1');
    });

    it('should accept zero as display order', () => {
      // Arrange

      const input = createInput({
        displayOrder: 0,
      });

      // Act

      const assignment = BranchMenuItemCategory.create(input);

      // Assert

      expect(assignment.displayOrder).toBe(0);
    });

    it('should accept a positive integer as display order', () => {
      // Arrange

      const input = createInput({
        displayOrder: 10,
      });

      // Act

      const assignment = BranchMenuItemCategory.create(input);

      // Assert

      expect(assignment.displayOrder).toBe(10);
    });

    it('should initialize createdAt and updatedAt with the same timestamp', () => {
      // Arrange & Act

      const assignment = BranchMenuItemCategory.create(createInput());

      // Assert

      expect(assignment.createdAt).toEqual(assignment.updatedAt);
    });

    it('should throw an error when the provided ID is empty', () => {
      // Arrange

      const input = createInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when branch ID is empty', () => {
      // Arrange

      const input = createInput({
        branchId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when branch menu item ID is empty', () => {
      // Arrange

      const input = createInput({
        branchMenuItemId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when branch menu category ID is empty', () => {
      // Arrange

      const input = createInput({
        branchMenuCategoryId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should reject negative display order', () => {
      // Arrange

      const input = createInput({
        displayOrder: -1,
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should reject fractional display order', () => {
      // Arrange

      const input = createInput({
        displayOrder: 1.5,
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.create(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should reject non-finite display order values', () => {
      // Arrange

      const invalidValues = [NaN, Infinity, -Infinity];

      // Act & Assert

      for (const displayOrder of invalidValues) {
        expect(() =>
          BranchMenuItemCategory.create(createInput({ displayOrder })),
        ).toThrow(InvalidBranchMenuItemCategoryDataError);
      }
    });
  });

  // ============================================================
  // RECONSTITUTE
  // ============================================================

  describe('reconstitute', () => {
    it('should reconstitute a branch menu item category with persisted properties', () => {
      // Arrange

      const input = createReconstituteInput();

      // Act

      const assignment = BranchMenuItemCategory.reconstitute(input);

      // Assert

      expect(assignment).toBeInstanceOf(BranchMenuItemCategory);
      expect(assignment.id).toBe(input.id);
      expect(assignment.organizationId).toBe(input.organizationId);
      expect(assignment.branchId).toBe(input.branchId);
      expect(assignment.branchMenuItemId).toBe(input.branchMenuItemId);
      expect(assignment.branchMenuCategoryId).toBe(input.branchMenuCategoryId);
      expect(assignment.displayOrder).toBe(input.displayOrder);
      expect(assignment.createdAt).toEqual(input.createdAt);
      expect(assignment.updatedAt).toEqual(input.updatedAt);
    });

    it('should normalize identifier properties', () => {
      // Arrange

      const input = createReconstituteInput({
        id: ' branch-menu-item-category-1 ',
        organizationId: ' organization-1 ',
        branchId: ' branch-1 ',
        branchMenuItemId: ' branch-menu-item-1 ',
        branchMenuCategoryId: ' branch-menu-category-1 ',
      });

      // Act

      const assignment = BranchMenuItemCategory.reconstitute(input);

      // Assert

      expect(assignment.id).toBe('branch-menu-item-category-1');
      expect(assignment.organizationId).toBe('organization-1');
      expect(assignment.branchId).toBe('branch-1');
      expect(assignment.branchMenuItemId).toBe('branch-menu-item-1');
      expect(assignment.branchMenuCategoryId).toBe('branch-menu-category-1');
    });

    it('should preserve display order when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        displayOrder: 15,
      });

      // Act

      const assignment = BranchMenuItemCategory.reconstitute(input);

      // Assert

      expect(assignment.displayOrder).toBe(15);
    });

    it('should throw an error when ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when branch ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        branchId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when branch menu item ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        branchMenuItemId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when branch menu category ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        branchMenuCategoryId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should reject invalid display order values', () => {
      // Arrange

      const invalidValues = [-1, 1.5, NaN, Infinity, -Infinity];

      // Act & Assert

      for (const displayOrder of invalidValues) {
        expect(() =>
          BranchMenuItemCategory.reconstitute(
            createReconstituteInput({ displayOrder }),
          ),
        ).toThrow(InvalidBranchMenuItemCategoryDataError);
      }
    });

    it('should throw an error when timestamps are invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('invalid'),
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should throw an error when creation date is later than update date', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('2026-01-03T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
      });

      // Act & Assert

      expect(() => BranchMenuItemCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuItemCategoryDataError,
      );
    });

    it('should protect internal timestamps from external mutation', () => {
      // Arrange

      const input = createReconstituteInput();
      const assignment = BranchMenuItemCategory.reconstitute(input);

      const originalCreatedAt = assignment.createdAt;
      const originalUpdatedAt = assignment.updatedAt;

      // Act

      input.createdAt.setFullYear(2030);
      assignment.createdAt.setFullYear(2040);
      assignment.updatedAt.setFullYear(2040);

      // Assert

      expect(assignment.createdAt).toEqual(originalCreatedAt);
      expect(assignment.updatedAt).toEqual(originalUpdatedAt);
    });
  });

  // ============================================================
  // CHANGE DISPLAY ORDER
  // ============================================================

  describe('changeDisplayOrder', () => {
    it('should change the display order', () => {
      // Arrange

      const assignment = BranchMenuItemCategory.create(
        createInput({ displayOrder: 2 }),
      );

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      assignment.changeDisplayOrder(5);

      // Assert

      expect(assignment.displayOrder).toBe(5);
      expect(assignment.updatedAt).toEqual(
        new Date('2026-01-02T10:00:00.000Z'),
      );
      expect(assignment.createdAt).toEqual(
        new Date('2026-01-01T10:00:00.000Z'),
      );
    });

    it('should not change updatedAt when display order remains unchanged', () => {
      // Arrange

      const assignment = BranchMenuItemCategory.create(
        createInput({ displayOrder: 5 }),
      );

      const originalUpdatedAt = assignment.updatedAt;

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      assignment.changeDisplayOrder(5);

      // Assert

      expect(assignment.displayOrder).toBe(5);
      expect(assignment.updatedAt).toEqual(originalUpdatedAt);
    });

    it('should reject invalid display order without modifying the entity', () => {
      // Arrange

      const assignment = BranchMenuItemCategory.create(
        createInput({ displayOrder: 2 }),
      );

      const originalUpdatedAt = assignment.updatedAt;
      const invalidValues = [-1, 1.5, NaN, Infinity, -Infinity];

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act & Assert

      for (const displayOrder of invalidValues) {
        expect(() => assignment.changeDisplayOrder(displayOrder)).toThrow(
          InvalidBranchMenuItemCategoryDataError,
        );
      }

      expect(assignment.displayOrder).toBe(2);
      expect(assignment.updatedAt).toEqual(originalUpdatedAt);
    });
  });
});
