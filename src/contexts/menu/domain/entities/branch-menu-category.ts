import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  BRANCH_MENU_CATEGORY_CODE,
  InvalidBranchMenuCategoryDataError,
  type BranchMenuCategoryDataErrorCode,
} from '../errors/invalid-branch-menu-category.error.js';

export interface BranchMenuCategoryProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;
  readonly isVisible: boolean;
  readonly displayOrder: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateBranchMenuCategoryInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;
  readonly isVisible?: boolean;
  readonly displayOrder: number;
}

export interface ReconstituteBranchMenuCategoryInput {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly menuCategoryId: string;
  readonly isVisible: boolean;
  readonly displayOrder: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class BranchMenuCategory extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _menuCategoryId: string;
  private _isVisible: boolean;
  private _displayOrder: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: BranchMenuCategoryProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._menuCategoryId = props.menuCategoryId;
    this._isVisible = props.isVisible;
    this._displayOrder = props.displayOrder;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  static create(input: CreateBranchMenuCategoryInput): BranchMenuCategory {
    const now = new Date();

    const props: BranchMenuCategoryProps = {
      id: this.createId(input.id),
      organizationId: this.normalizeRequiredText(
        input.organizationId,
        BRANCH_MENU_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      branchId: this.normalizeRequiredText(
        input.branchId,
        BRANCH_MENU_CATEGORY_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      menuCategoryId: this.normalizeRequiredText(
        input.menuCategoryId,
        BRANCH_MENU_CATEGORY_CODE.MENU_CATEGORY_ID_REQUIRED,
        'Menu category ID is required.',
      ),
      isVisible: input.isVisible === undefined ? true : input.isVisible,
      displayOrder: input.displayOrder,
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    return new BranchMenuCategory(props);
  }

  static reconstitute(
    input: ReconstituteBranchMenuCategoryInput,
  ): BranchMenuCategory {
    const props: BranchMenuCategoryProps = {
      id: this.requireId(input.id),
      organizationId: this.normalizeRequiredText(
        input.organizationId,
        BRANCH_MENU_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      branchId: this.normalizeRequiredText(
        input.branchId,
        BRANCH_MENU_CATEGORY_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      menuCategoryId: this.normalizeRequiredText(
        input.menuCategoryId,
        BRANCH_MENU_CATEGORY_CODE.MENU_CATEGORY_ID_REQUIRED,
        'Menu category ID is required.',
      ),
      isVisible: input.isVisible,
      displayOrder: input.displayOrder,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);

    return new BranchMenuCategory(props);
  }

  private static createId(id?: string): UniqueId {
    if (id === undefined) {
      return new UniqueId();
    }

    return this.requireId(id);
  }

  private static requireId(id: string): UniqueId {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new InvalidBranchMenuCategoryDataError(
        BRANCH_MENU_CATEGORY_CODE.ID_REQUIRED,
        'Branch menu category ID is required.',
      );
    }

    return new UniqueId(id.trim());
  }

  private static normalizeRequiredText(
    value: string,
    code: BranchMenuCategoryDataErrorCode,
    message: string,
  ): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidBranchMenuCategoryDataError(code, message);
    }

    return value.trim();
  }

  private static validate(props: BranchMenuCategoryProps): void {
    if (typeof props.isVisible !== 'boolean') {
      throw new InvalidBranchMenuCategoryDataError(
        BRANCH_MENU_CATEGORY_CODE.IS_VISIBLE_INVALID,
        'Visibility value must be a boolean.',
      );
    }

    this.validateDisplayOrder(props.displayOrder);

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidBranchMenuCategoryDataError(
        BRANCH_MENU_CATEGORY_CODE.TIMESTAMPS_INVALID,
        'Branch menu category timestamps are invalid.',
      );
    }
  }

  private static validateDisplayOrder(displayOrder: number): void {
    if (!Number.isInteger(displayOrder) || displayOrder < 0) {
      throw new InvalidBranchMenuCategoryDataError(
        BRANCH_MENU_CATEGORY_CODE.DISPLAY_ORDER_INVALID,
        'Display order must be a non-negative integer.',
      );
    }
  }

  private touch(): void {
    this._updatedAt = new Date();
  }

  get id(): string {
    return this._id.getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get branchId(): string {
    return this._branchId;
  }

  get menuCategoryId(): string {
    return this._menuCategoryId;
  }

  get isVisible(): boolean {
    return this._isVisible;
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

  show(): void {
    if (this._isVisible) {
      return;
    }

    this._isVisible = true;
    this.touch();
  }

  hide(): void {
    if (!this._isVisible) {
      return;
    }

    this._isVisible = false;
    this.touch();
  }

  changeDisplayOrder(displayOrder: number): void {
    BranchMenuCategory.validateDisplayOrder(displayOrder);

    if (this._displayOrder === displayOrder) {
      return;
    }

    this._displayOrder = displayOrder;
    this.touch();
  }
}
