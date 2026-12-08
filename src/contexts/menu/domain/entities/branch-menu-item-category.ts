import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  BRANCH_MENU_ITEM_CATEGORY_CODE,
  InvalidBranchMenuItemCategoryDataError,
  type BranchMenuItemCategoryDataErrorCode,
} from '../errors/invalid-branch-menu-item-category.error.js';

export interface BranchMenuItemCategoryProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly branchMenuCategoryId: string;
  readonly displayOrder: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateBranchMenuItemCategoryInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly branchMenuCategoryId: string;
  readonly displayOrder: number;
}

export interface ReconstituteBranchMenuItemCategoryInput {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly branchMenuItemId: string;
  readonly branchMenuCategoryId: string;
  readonly displayOrder: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class BranchMenuItemCategory extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _branchMenuItemId: string;
  private readonly _branchMenuCategoryId: string;
  private _displayOrder: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: BranchMenuItemCategoryProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._branchMenuItemId = props.branchMenuItemId;
    this._branchMenuCategoryId = props.branchMenuCategoryId;
    this._displayOrder = props.displayOrder;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  // Creates
  static create(
    input: CreateBranchMenuItemCategoryInput,
  ): BranchMenuItemCategory {
    const now = new Date();

    const props: BranchMenuItemCategoryProps = {
      id: this.createId(input.id),
      organizationId: this.normalizeRequiredText(
        input.organizationId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      branchId: this.normalizeRequiredText(
        input.branchId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      branchMenuItemId: this.normalizeRequiredText(
        input.branchMenuItemId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
        'Branch menu item ID is required.',
      ),
      branchMenuCategoryId: this.normalizeRequiredText(
        input.branchMenuCategoryId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.BRANCH_MENU_CATEGORY_ID_REQUIRED,
        'Branch menu category ID is required.',
      ),
      displayOrder: input.displayOrder,
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    return new BranchMenuItemCategory(props);
  }

  // Restores
  static reconstitute(
    input: ReconstituteBranchMenuItemCategoryInput,
  ): BranchMenuItemCategory {
    const props: BranchMenuItemCategoryProps = {
      id: this.requireId(input.id),
      organizationId: this.normalizeRequiredText(
        input.organizationId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      branchId: this.normalizeRequiredText(
        input.branchId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      branchMenuItemId: this.normalizeRequiredText(
        input.branchMenuItemId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
        'Branch menu item ID is required.',
      ),
      branchMenuCategoryId: this.normalizeRequiredText(
        input.branchMenuCategoryId,
        BRANCH_MENU_ITEM_CATEGORY_CODE.BRANCH_MENU_CATEGORY_ID_REQUIRED,
        'Branch menu category ID is required.',
      ),
      displayOrder: input.displayOrder,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);

    return new BranchMenuItemCategory(props);
  }

  // Generates a new ID or validates the provided ID.
  private static createId(id?: string): UniqueId {
    if (id === undefined) {
      return new UniqueId();
    }

    return this.requireId(id);
  }

  private static requireId(id: string): UniqueId {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new InvalidBranchMenuItemCategoryDataError(
        BRANCH_MENU_ITEM_CATEGORY_CODE.ID_REQUIRED,
        'Branch menu item category ID is required.',
      );
    }

    return new UniqueId(id.trim());
  }

  // Trims and validates required identifiers.
  private static normalizeRequiredText(
    value: string,
    code: BranchMenuItemCategoryDataErrorCode,
    message: string,
  ): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidBranchMenuItemCategoryDataError(code, message);
    }

    return value.trim();
  }

  // Validates the assignment's domain invariants.
  private static validate(props: BranchMenuItemCategoryProps): void {
    this.validateDisplayOrder(props.displayOrder);

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidBranchMenuItemCategoryDataError(
        BRANCH_MENU_ITEM_CATEGORY_CODE.TIMESTAMPS_INVALID,
        'Branch menu item category timestamps are invalid.',
      );
    }
  }

  // Ensures the item has a valid position within its category.
  private static validateDisplayOrder(displayOrder: number): void {
    if (!Number.isInteger(displayOrder) || displayOrder < 0) {
      throw new InvalidBranchMenuItemCategoryDataError(
        BRANCH_MENU_ITEM_CATEGORY_CODE.DISPLAY_ORDER_INVALID,
        'Display order must be a non-negative integer.',
      );
    }
  }

  private touch(): void {
    this._updatedAt = new Date();
  }

  // Getters

  get id(): string {
    return this._id.getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get branchId(): string {
    return this._branchId;
  }

  get branchMenuItemId(): string {
    return this._branchMenuItemId;
  }

  get branchMenuCategoryId(): string {
    return this._branchMenuCategoryId;
  }

  get displayOrder(): number {
    return this._displayOrder;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt);
  }

  // Changes the item's position within its assigned category.
  changeDisplayOrder(displayOrder: number): void {
    BranchMenuItemCategory.validateDisplayOrder(displayOrder);

    if (this._displayOrder === displayOrder) {
      return;
    }

    this._displayOrder = displayOrder;
    this.touch();
  }
}
