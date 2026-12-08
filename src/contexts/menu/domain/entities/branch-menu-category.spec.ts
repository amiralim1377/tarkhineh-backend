import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BranchMenuCategory } from './branch-menu-category.js';
import { InvalidBranchMenuCategoryDataError } from '../errors/invalid-branch-menu-category.error.js';
import type {
  CreateBranchMenuCategoryInput,
  ReconstituteBranchMenuCategoryInput,
} from './branch-menu-category.js';

function createInput(
  overrides: Partial<CreateBranchMenuCategoryInput> = {},
): CreateBranchMenuCategoryInput {
  return {
    id: 'branch-menu-category-1',
    organizationId: 'organization-1',
    branchId: 'branch-1',
    menuCategoryId: 'menu-category-1',
    displayOrder: 2,
    ...overrides,
  };
}

function createReconstituteInput(
  overrides: Partial<ReconstituteBranchMenuCategoryInput> = {},
): ReconstituteBranchMenuCategoryInput {
  return {
    id: 'branch-menu-category-1',
    organizationId: 'organization-1',
    branchId: 'branch-1',
    menuCategoryId: 'menu-category-1',
    isVisible: true,
    displayOrder: 2,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-02T10:00:00.000Z'),
    ...overrides,
  };
}

describe('BranchMenuCategory', () => {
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
    it('should create a branch menu category with the provided properties', () => {
      // Arrange

      const input = createInput({
        isVisible: false,
        displayOrder: 5,
      });

      // Act

      const category = BranchMenuCategory.create(input);

      // Assert

      expect(category).toBeInstanceOf(BranchMenuCategory);
      expect(category.id).toBe(input.id);
      expect(category.organizationId).toBe(input.organizationId);
      expect(category.branchId).toBe(input.branchId);
      expect(category.menuCategoryId).toBe(input.menuCategoryId);
      expect(category.isVisible).toBe(false);
      expect(category.displayOrder).toBe(5);
    });

    it('should generate an ID when no ID is provided', () => {
      // Arrange

      const input: CreateBranchMenuCategoryInput = {
        organizationId: 'organization-1',
        branchId: 'branch-1',
        menuCategoryId: 'menu-category-1',
        displayOrder: 2,
      };

      // Act

      const category = BranchMenuCategory.create(input);

      // Assert

      expect(category.id).toBeTruthy();
      expect(category.id.length).toBeGreaterThan(0);
    });

    it('should normalize identifier properties', () => {
      // Arrange

      const input = createInput({
        id: ' branch-menu-category-1 ',
        organizationId: ' organization-1 ',
        branchId: ' branch-1 ',
        menuCategoryId: ' menu-category-1 ',
      });

      // Act

      const category = BranchMenuCategory.create(input);

      // Assert

      expect(category.id).toBe('branch-menu-category-1');
      expect(category.organizationId).toBe('organization-1');
      expect(category.branchId).toBe('branch-1');
      expect(category.menuCategoryId).toBe('menu-category-1');
    });

    it('should set visibility to true by default', () => {
      // Arrange & Act

      const category = BranchMenuCategory.create(createInput());

      // Assert

      expect(category.isVisible).toBe(true);
    });

    it('should accept false as visibility value', () => {
      // Arrange

      const input = createInput({
        isVisible: false,
      });

      // Act

      const category = BranchMenuCategory.create(input);

      // Assert

      expect(category.isVisible).toBe(false);
    });

    it('should accept zero as display order', () => {
      // Arrange

      const input = createInput({
        displayOrder: 0,
      });

      // Act

      const category = BranchMenuCategory.create(input);

      // Assert

      expect(category.displayOrder).toBe(0);
    });

    it('should accept a positive integer as display order', () => {
      // Arrange

      const input = createInput({
        displayOrder: 10,
      });

      // Act

      const category = BranchMenuCategory.create(input);

      // Assert

      expect(category.displayOrder).toBe(10);
    });

    it('should initialize createdAt and updatedAt with the same timestamp', () => {
      // Arrange & Act

      const category = BranchMenuCategory.create(createInput());

      // Assert

      expect(category.createdAt).toEqual(category.updatedAt);
    });

    it('should throw an error when the provided ID is empty', () => {
      // Arrange

      const input = createInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.create(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.create(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when branch ID is empty', () => {
      // Arrange

      const input = createInput({
        branchId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.create(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when menu category ID is empty', () => {
      // Arrange

      const input = createInput({
        menuCategoryId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.create(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should reject non-boolean visibility values', () => {
      // Arrange

      const input = createInput({
        isVisible: 'yes' as unknown as boolean,
      });

      // Act & Assert

      expect(() => BranchMenuCategory.create(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should reject invalid display order values', () => {
      // Arrange

      const invalidValues = [-1, 1.5, NaN, Infinity, -Infinity];

      // Act & Assert

      for (const displayOrder of invalidValues) {
        expect(() =>
          BranchMenuCategory.create(createInput({ displayOrder })),
        ).toThrow(InvalidBranchMenuCategoryDataError);
      }
    });
  });

  // ============================================================
  // RECONSTITUTE
  // ============================================================

  describe('reconstitute', () => {
    it('should reconstitute a branch menu category with persisted properties', () => {
      // Arrange

      const input = createReconstituteInput();

      // Act

      const category = BranchMenuCategory.reconstitute(input);

      // Assert

      expect(category).toBeInstanceOf(BranchMenuCategory);
      expect(category.id).toBe(input.id);
      expect(category.organizationId).toBe(input.organizationId);
      expect(category.branchId).toBe(input.branchId);
      expect(category.menuCategoryId).toBe(input.menuCategoryId);
      expect(category.isVisible).toBe(true);
      expect(category.displayOrder).toBe(2);
      expect(category.createdAt).toEqual(input.createdAt);
      expect(category.updatedAt).toEqual(input.updatedAt);
    });

    it('should preserve hidden state when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        isVisible: false,
      });

      // Act

      const category = BranchMenuCategory.reconstitute(input);

      // Assert

      expect(category.isVisible).toBe(false);
    });

    it('should normalize identifier properties', () => {
      // Arrange

      const input = createReconstituteInput({
        id: ' branch-menu-category-1 ',
        organizationId: ' organization-1 ',
        branchId: ' branch-1 ',
        menuCategoryId: ' menu-category-1 ',
      });

      // Act

      const category = BranchMenuCategory.reconstitute(input);

      // Assert

      expect(category.id).toBe('branch-menu-category-1');
      expect(category.organizationId).toBe('organization-1');
      expect(category.branchId).toBe('branch-1');
      expect(category.menuCategoryId).toBe('menu-category-1');
    });

    it('should preserve display order when reconstituting', () => {
      // Arrange

      const input = createReconstituteInput({
        displayOrder: 15,
      });

      // Act

      const category = BranchMenuCategory.reconstitute(input);

      // Assert

      expect(category.displayOrder).toBe(15);
    });

    it('should throw an error when ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        id: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when organization ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        organizationId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when branch ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        branchId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when menu category ID is empty', () => {
      // Arrange

      const input = createReconstituteInput({
        menuCategoryId: '   ',
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should reject non-boolean visibility values', () => {
      // Arrange

      const input = createReconstituteInput({
        isVisible: 'yes' as unknown as boolean,
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should reject invalid display order values', () => {
      // Arrange

      const invalidValues = [-1, 1.5, NaN, Infinity, -Infinity];

      // Act & Assert

      for (const displayOrder of invalidValues) {
        expect(() =>
          BranchMenuCategory.reconstitute(
            createReconstituteInput({ displayOrder }),
          ),
        ).toThrow(InvalidBranchMenuCategoryDataError);
      }
    });

    it('should throw an error when timestamps are invalid', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('invalid'),
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should throw an error when creation date is later than update date', () => {
      // Arrange

      const input = createReconstituteInput({
        createdAt: new Date('2026-01-03T10:00:00.000Z'),
        updatedAt: new Date('2026-01-02T10:00:00.000Z'),
      });

      // Act & Assert

      expect(() => BranchMenuCategory.reconstitute(input)).toThrow(
        InvalidBranchMenuCategoryDataError,
      );
    });

    it('should protect internal timestamps from external mutation', () => {
      // Arrange

      const input = createReconstituteInput();
      const category = BranchMenuCategory.reconstitute(input);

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

  // ============================================================
  // SHOW
  // ============================================================

  describe('show', () => {
    it('should make a hidden category visible', () => {
      // Arrange

      const category = BranchMenuCategory.create(
        createInput({ isVisible: false }),
      );

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      category.show();

      // Assert

      expect(category.isVisible).toBe(true);
      expect(category.updatedAt).toEqual(new Date('2026-01-02T10:00:00.000Z'));
    });

    it('should not change updatedAt when category is already visible', () => {
      // Arrange

      const category = BranchMenuCategory.create(createInput());
      const originalUpdatedAt = category.updatedAt;

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      category.show();

      // Assert

      expect(category.isVisible).toBe(true);
      expect(category.updatedAt).toEqual(originalUpdatedAt);
    });
  });

  // ============================================================
  // HIDE
  // ============================================================

  describe('hide', () => {
    it('should hide a visible category', () => {
      // Arrange

      const category = BranchMenuCategory.create(createInput());

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      category.hide();

      // Assert

      expect(category.isVisible).toBe(false);
      expect(category.updatedAt).toEqual(new Date('2026-01-02T10:00:00.000Z'));
    });

    it('should not change updatedAt when category is already hidden', () => {
      // Arrange

      const category = BranchMenuCategory.create(
        createInput({ isVisible: false }),
      );

      const originalUpdatedAt = category.updatedAt;

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      category.hide();

      // Assert

      expect(category.isVisible).toBe(false);
      expect(category.updatedAt).toEqual(originalUpdatedAt);
    });
  });

  // ============================================================
  // CHANGE DISPLAY ORDER
  // ============================================================

  describe('changeDisplayOrder', () => {
    it('should change the display order', () => {
      // Arrange

      const category = BranchMenuCategory.create(
        createInput({ displayOrder: 2 }),
      );

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      category.changeDisplayOrder(5);

      // Assert

      expect(category.displayOrder).toBe(5);
      expect(category.updatedAt).toEqual(new Date('2026-01-02T10:00:00.000Z'));
      expect(category.createdAt).toEqual(new Date('2026-01-01T10:00:00.000Z'));
    });

    it('should not change updatedAt when display order remains unchanged', () => {
      // Arrange

      const category = BranchMenuCategory.create(
        createInput({ displayOrder: 5 }),
      );

      const originalUpdatedAt = category.updatedAt;

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act

      category.changeDisplayOrder(5);

      // Assert

      expect(category.displayOrder).toBe(5);
      expect(category.updatedAt).toEqual(originalUpdatedAt);
    });

    it('should reject invalid display order without modifying the entity', () => {
      // Arrange

      const category = BranchMenuCategory.create(
        createInput({ displayOrder: 2 }),
      );

      const originalUpdatedAt = category.updatedAt;
      const invalidValues = [-1, 1.5, NaN, Infinity, -Infinity];

      vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));

      // Act & Assert

      for (const displayOrder of invalidValues) {
        expect(() => category.changeDisplayOrder(displayOrder)).toThrow(
          InvalidBranchMenuCategoryDataError,
        );
      }

      expect(category.displayOrder).toBe(2);
      expect(category.updatedAt).toEqual(originalUpdatedAt);
    });
  });
});
