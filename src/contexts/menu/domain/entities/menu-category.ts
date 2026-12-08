import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  InvalidMenuCategoryDataError,
  MENU_CATEGORY_CODE,
} from '../errors/invalid-menu-category.error.js';
import {
  MENU_CATEGORY_STATUS,
  type MenuCategoryStatus,
} from '../types/menu-category-status.js';

export interface MenuCategoryProps {
  id: UniqueId;
  organizationId: string;
  ownerBranchId: string | null;

  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  imageId: string | null;

  status: MenuCategoryStatus;

  createdAt: Date;
  updatedAt: Date;
}

export interface CreateMenuCategoryInput {
  id?: string;
  organizationId: string;
  ownerBranchId?: string | null;

  nameFa: string;
  nameEn?: string | null;
  descriptionFa?: string | null;
  descriptionEn?: string | null;
  imageId?: string | null;
}

export interface ReconstituteMenuCategoryInput {
  id: string;
  organizationId: string;
  ownerBranchId: string | null;

  nameFa: string;
  nameEn: string | null;
  descriptionFa: string | null;
  descriptionEn: string | null;
  imageId: string | null;

  status: MenuCategoryStatus;

  createdAt: Date;
  updatedAt: Date;
}

export interface UpdateMenuCategoryInput {
  nameFa?: string;
  nameEn?: string | null;
  descriptionFa?: string | null;
  descriptionEn?: string | null;
  imageId?: string | null;
}

export class MenuCategory extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _ownerBranchId: string | null;
  private _nameFa: string;
  private _nameEn: string | null;
  private _descriptionFa: string | null;
  private _descriptionEn: string | null;
  private _imageId: string | null;
  private _status: MenuCategoryStatus;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: MenuCategoryProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._ownerBranchId = props.ownerBranchId;
    this._nameFa = props.nameFa;
    this._nameEn = props.nameEn;
    this._descriptionFa = props.descriptionFa;
    this._descriptionEn = props.descriptionEn;
    this._imageId = props.imageId;
    this._status = props.status;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  // ============================================================
  // FACTORY METHODS
  // ============================================================

  static create(input: CreateMenuCategoryInput): MenuCategory {
    // Normalize and validate the optional ID.
    const id = input.id?.trim();

    if (input.id !== undefined && !id) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.ID_REQUIRED,
        'Menu category ID is required.',
      );
    }

    const now = new Date();

    const props: MenuCategoryProps = {
      id: new UniqueId(id),
      organizationId: input.organizationId.trim(),
      ownerBranchId: this.normalizeOwnerBranchId(input.ownerBranchId),
      nameFa: input.nameFa.trim(),
      nameEn: this.normalizeOptionalText(input.nameEn),
      descriptionFa: this.normalizeOptionalText(input.descriptionFa),
      descriptionEn: this.normalizeOptionalText(input.descriptionEn),
      imageId: this.normalizeOptionalText(input.imageId),
      status: MENU_CATEGORY_STATUS.ACTIVE,
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    return new MenuCategory(props);
  }

  static reconstitute(input: ReconstituteMenuCategoryInput): MenuCategory {
    // Validate and normalize the persisted ID.
    const id = input.id?.trim();

    if (!id) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.ID_REQUIRED,
        'Menu category ID is required.',
      );
    }

    // Rebuild the entity using the same normalization rules as create().
    const props: MenuCategoryProps = {
      id: new UniqueId(id),
      organizationId: input.organizationId.trim(),
      ownerBranchId: this.normalizeOwnerBranchId(input.ownerBranchId),
      nameFa: input.nameFa.trim(),
      nameEn: this.normalizeOptionalText(input.nameEn),
      descriptionFa: this.normalizeOptionalText(input.descriptionFa),
      descriptionEn: this.normalizeOptionalText(input.descriptionEn),
      imageId: this.normalizeOptionalText(input.imageId),
      status: input.status,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);

    return new MenuCategory(props);
  }

  // ============================================================
  // VALIDATION
  // ============================================================

  private static validate(props: MenuCategoryProps): void {
    // Organization ID is required.
    if (!props.organizationId.trim()) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      );
    }

    // A Persian category name is required.
    if (!props.nameFa.trim()) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.NAME_FA_REQUIRED,
        'Persian name is required.',
      );
    }

    // Branch ownership must be either null or a non-empty ID.
    if (props.ownerBranchId !== null && !props.ownerBranchId.trim()) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.OWNER_BRANCH_ID_INVALID,
        'Owner branch ID cannot be empty.',
      );
    }

    // Validate the category status.
    if (!Object.values(MENU_CATEGORY_STATUS).includes(props.status)) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.STATUS_INVALID,
        'Menu category status is invalid.',
      );
    }

    // Validate timestamps.
    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.TIMESTAMPS_INVALID,
        'Menu category timestamps are invalid.',
      );
    }
  }

  // ============================================================
  // NORMALIZATION
  // ============================================================

  private static normalizeOptionalText(value?: string | null): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    const normalized = value.trim();

    return normalized.length > 0 ? normalized : null;
  }

  private static normalizeOwnerBranchId(value?: string | null): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    const normalized = value.trim();

    if (!normalized) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.OWNER_BRANCH_ID_INVALID,
        'Owner branch ID cannot be empty.',
      );
    }

    return normalized;
  }

  // ============================================================
  // PRIVATE METHODS
  // ============================================================

  private assertNotArchived(): void {
    if (this.isArchived()) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
        'Archived menu categories cannot be modified.',
      );
    }
  }

  private touch(): void {
    this._updatedAt = new Date();
  }

  // ============================================================
  // GETTERS
  // ============================================================

  get id(): string {
    return this._id.getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get ownerBranchId(): string | null {
    return this._ownerBranchId;
  }

  get nameFa(): string {
    return this._nameFa;
  }

  get nameEn(): string | null {
    return this._nameEn;
  }

  get descriptionFa(): string | null {
    return this._descriptionFa;
  }

  get descriptionEn(): string | null {
    return this._descriptionEn;
  }

  get imageId(): string | null {
    return this._imageId;
  }

  get status(): MenuCategoryStatus {
    return this._status;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt);
  }

  // ============================================================
  // OWNERSHIP CHECKS
  // ============================================================

  isOrganizationOwned(): boolean {
    return this._ownerBranchId === null;
  }

  isBranchOwned(): boolean {
    return this._ownerBranchId !== null;
  }

  // ============================================================
  // STATUS CHECKS
  // ============================================================

  isActive(): boolean {
    return this._status === MENU_CATEGORY_STATUS.ACTIVE;
  }

  isInactive(): boolean {
    return this._status === MENU_CATEGORY_STATUS.INACTIVE;
  }

  isArchived(): boolean {
    return this._status === MENU_CATEGORY_STATUS.ARCHIVED;
  }

  // ============================================================
  // DOMAIN BEHAVIORS
  // ============================================================

  update(input: UpdateMenuCategoryInput): void {
    this.assertNotArchived();

    // Preserve the current value when a field is omitted.
    // Normalize explicitly supplied values.
    const nameFa =
      input.nameFa === undefined
        ? this._nameFa
        : MenuCategory.normalizeOptionalText(input.nameFa);

    if (!nameFa) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.NAME_FA_REQUIRED,
        'Persian name is required.',
      );
    }

    const nameEn =
      input.nameEn === undefined
        ? this._nameEn
        : MenuCategory.normalizeOptionalText(input.nameEn);

    const descriptionFa =
      input.descriptionFa === undefined
        ? this._descriptionFa
        : MenuCategory.normalizeOptionalText(input.descriptionFa);

    const descriptionEn =
      input.descriptionEn === undefined
        ? this._descriptionEn
        : MenuCategory.normalizeOptionalText(input.descriptionEn);

    const imageId =
      input.imageId === undefined
        ? this._imageId
        : MenuCategory.normalizeOptionalText(input.imageId);

    // Avoid unnecessary updates when nothing has changed.
    const hasChanges =
      nameFa !== this._nameFa ||
      nameEn !== this._nameEn ||
      descriptionFa !== this._descriptionFa ||
      descriptionEn !== this._descriptionEn ||
      imageId !== this._imageId;

    if (!hasChanges) {
      return;
    }

    this._nameFa = nameFa;
    this._nameEn = nameEn;
    this._descriptionFa = descriptionFa;
    this._descriptionEn = descriptionEn;
    this._imageId = imageId;

    this.touch();
  }

  activate(): void {
    // Archived categories cannot be activated.
    if (this.isArchived()) {
      throw new InvalidMenuCategoryDataError(
        MENU_CATEGORY_CODE.ARCHIVED_CANNOT_BE_ACTIVATED,
        'Archived menu categories cannot be activated.',
      );
    }

    // Avoid unnecessary state changes.
    if (this.isActive()) {
      return;
    }

    this._status = MENU_CATEGORY_STATUS.ACTIVE;

    this.touch();
  }

  deactivate(): void {
    this.assertNotArchived();

    // Avoid unnecessary state changes.
    if (this.isInactive()) {
      return;
    }

    this._status = MENU_CATEGORY_STATUS.INACTIVE;

    this.touch();
  }

  archive(): void {
    // Archiving an already archived category is an idempotent operation.
    if (this.isArchived()) {
      return;
    }

    this._status = MENU_CATEGORY_STATUS.ARCHIVED;

    this.touch();
  }

  restore(): void {
    if (!this.isArchived()) {
      return;
    }

    // Restored categories must remain inactive until explicitly activated.
    this._status = MENU_CATEGORY_STATUS.INACTIVE;

    this.touch();
  }
}
