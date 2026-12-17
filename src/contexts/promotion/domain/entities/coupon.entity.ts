import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidCouponDataError } from '../errors/invalid-coupon-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import { PromotionStateTransitionError } from '../errors/promotion-state-transition.error.js';
import type { PromotionDomainEvent } from '../events/promotion-domain-events.js';
import {
  COUPON_STATUS,
  type CouponStatus,
} from '../types/coupon-status.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../types/owner-type.type.js';
import { CouponCode } from '../value-objects/coupon-code.vo.js';
import { ScheduleWindow } from '../value-objects/schedule-window.vo.js';
import type { Promotion } from './promotion.entity.js';

export interface CreateCouponInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly promotionId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly branchId?: string | null;
  readonly code: string;
  readonly status?: 'ENABLED' | 'PAUSED';
  readonly startsAt?: Date | null;
  readonly endsAt?: Date | null;
  readonly maxTotalUses?: number | null;
  readonly maxUsesPerCustomer?: number | null;
  readonly createdByUserId?: string | null;
  readonly now?: Date;
}

export interface ReconstituteCouponInput {
  readonly id: string;
  readonly organizationId: string;
  readonly promotionId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly branchId: string | null;
  readonly code: string;
  readonly status: CouponStatus;
  readonly startsAt: Date | null;
  readonly endsAt: Date | null;
  readonly maxTotalUses: number | null;
  readonly maxUsesPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface UpdateCouponInput {
  readonly startsAt?: Date | null;
  readonly endsAt?: Date | null;
  readonly maxTotalUses?: number | null;
  readonly maxUsesPerCustomer?: number | null;
  readonly now?: Date;
}

interface CouponProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly promotionId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly branchId: string | null;
  readonly code: CouponCode;
  readonly status: CouponStatus;
  readonly schedule: ScheduleWindow | null;
  readonly maxTotalUses: number | null;
  readonly maxUsesPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Coupon extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _promotionId: string;
  private readonly _ownerType: PromotionOwnerType;
  private readonly _ownerBranchId: string | null;
  private readonly _branchId: string | null;
  private readonly _code: CouponCode;
  private _status: CouponStatus;
  private _schedule: ScheduleWindow | null;
  private _maxTotalUses: number | null;
  private _maxUsesPerCustomer: number | null;
  private readonly _reservedCount: number;
  private readonly _redeemedCount: number;
  private readonly _version: number;
  private readonly _createdByUserId: string | null;
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private readonly _domainEvents: PromotionDomainEvent[] = [];

  private constructor(props: CouponProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._promotionId = props.promotionId;
    this._ownerType = props.ownerType;
    this._ownerBranchId = props.ownerBranchId;
    this._branchId = props.branchId;
    this._code = props.code;
    this._status = props.status;
    this._schedule = props.schedule;
    this._maxTotalUses = props.maxTotalUses;
    this._maxUsesPerCustomer = props.maxUsesPerCustomer;
    this._reservedCount = props.reservedCount;
    this._redeemedCount = props.redeemedCount;
    this._version = props.version;
    this._createdByUserId = props.createdByUserId;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  static create(input: CreateCouponInput): Coupon {
    const id = input.id?.trim();
    if (input.id !== undefined && !id) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Coupon ID cannot be empty.',
      );
    }

    const now = input.now ? new Date(input.now) : new Date();
    const initialStatus = input.status ?? COUPON_STATUS.ENABLED;
    if (
      initialStatus !== COUPON_STATUS.ENABLED &&
      initialStatus !== COUPON_STATUS.PAUSED
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.STATUS_INVALID,
        `Coupon initial status must be ENABLED or PAUSED, received "${String(initialStatus)}".`,
      );
    }

    const ownerBranchId = this.normalizeOptionalText(input.ownerBranchId);
    const branchId =
      input.ownerType === PROMOTION_OWNER_TYPE.BRANCH
        ? ownerBranchId
        : this.normalizeOptionalText(input.branchId);

    if (
      input.ownerType === PROMOTION_OWNER_TYPE.BRANCH &&
      input.branchId !== undefined &&
      input.branchId !== null &&
      input.branchId.trim() !== ownerBranchId
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_BRANCH_SCOPE_INVALID,
        'Branch-owned coupon cannot specify a different branchId.',
      );
    }

    const schedule = this.buildOptionalSchedule(input.startsAt, input.endsAt);

    const props: CouponProps = {
      id: new UniqueId(id),
      organizationId: this.requireText(
        input.organizationId,
        PROMOTION_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      promotionId: this.requireText(
        input.promotionId,
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Promotion ID is required.',
      ),
      ownerType: input.ownerType,
      ownerBranchId,
      branchId,
      code: CouponCode.create(input.code),
      status: initialStatus,
      schedule,
      maxTotalUses: this.normalizePositiveOptionalInt(
        input.maxTotalUses,
        'maxTotalUses',
      ),
      maxUsesPerCustomer: this.normalizePositiveOptionalInt(
        input.maxUsesPerCustomer,
        'maxUsesPerCustomer',
      ),
      reservedCount: 0,
      redeemedCount: 0,
      version: 1,
      createdByUserId: this.normalizeOptionalText(input.createdByUserId),
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    const coupon = new Coupon(props);
    coupon._domainEvents.push({
      eventType: 'promotion.coupon.created',
      occurredAt: now,
      organizationId: coupon.organizationId,
      couponId: coupon.id,
      promotionId: coupon.promotionId,
      code: coupon.code.value,
    } as PromotionDomainEvent);

    return coupon;
  }

  static reconstitute(input: ReconstituteCouponInput): Coupon {
    const id = this.requireText(
      input.id,
      PROMOTION_ERROR_CODE.ID_REQUIRED,
      'Coupon ID is required.',
    );

    const ownerBranchId = this.normalizeOptionalText(input.ownerBranchId);
    const branchId = this.normalizeOptionalText(input.branchId);
    const schedule = this.buildOptionalSchedule(input.startsAt, input.endsAt);

    const props: CouponProps = {
      id: new UniqueId(id),
      organizationId: this.requireText(
        input.organizationId,
        PROMOTION_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      promotionId: this.requireText(
        input.promotionId,
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Promotion ID is required.',
      ),
      ownerType: input.ownerType,
      ownerBranchId,
      branchId,
      code: CouponCode.create(input.code),
      status: input.status,
      schedule,
      maxTotalUses: this.normalizePositiveOptionalInt(
        input.maxTotalUses,
        'maxTotalUses',
      ),
      maxUsesPerCustomer: this.normalizePositiveOptionalInt(
        input.maxUsesPerCustomer,
        'maxUsesPerCustomer',
      ),
      reservedCount: input.reservedCount,
      redeemedCount: input.redeemedCount,
      version: input.version,
      createdByUserId: this.normalizeOptionalText(input.createdByUserId),
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);
    return new Coupon(props);
  }

  private static requireText(
    value: string,
    code: (typeof PROMOTION_ERROR_CODE)[keyof typeof PROMOTION_ERROR_CODE],
    message: string,
  ): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidCouponDataError(code, message);
    }
    return value.trim();
  }

  private static normalizeOptionalText(value?: string | null): string | null {
    if (value === null || value === undefined) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private static buildOptionalSchedule(
    startsAt?: Date | null,
    endsAt?: Date | null,
  ): ScheduleWindow | null {
    const hasStart = startsAt !== null && startsAt !== undefined;
    const hasEnd = endsAt !== null && endsAt !== undefined;

    if (!hasStart && !hasEnd) {
      return null;
    }

    if (!hasStart || !hasEnd) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.SCHEDULE_INVALID,
        'Coupon schedule must provide both startsAt and endsAt, or neither.',
      );
    }

    return ScheduleWindow.create(startsAt, endsAt);
  }

  private static normalizePositiveOptionalInt(
    value: number | null | undefined,
    field: string,
  ): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        `${field} must be a positive safe integer or null.`,
      );
    }
    return value;
  }

  private static validate(props: CouponProps): void {
    if (!Object.values(PROMOTION_OWNER_TYPE).includes(props.ownerType)) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.OWNER_TYPE_INVALID,
        `Unsupported coupon owner type "${String(props.ownerType)}".`,
      );
    }

    if (props.ownerType === PROMOTION_OWNER_TYPE.BRANCH) {
      if (!props.ownerBranchId) {
        throw new InvalidCouponDataError(
          PROMOTION_ERROR_CODE.OWNER_BRANCH_ID_REQUIRED,
          'Branch-owned coupon requires ownerBranchId.',
        );
      }
      if (props.branchId !== props.ownerBranchId) {
        throw new InvalidCouponDataError(
          PROMOTION_ERROR_CODE.COUPON_BRANCH_SCOPE_INVALID,
          'Branch-owned coupon branchId must equal ownerBranchId.',
        );
      }
    } else if (props.ownerBranchId !== null) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.OWNER_BRANCH_ID_FORBIDDEN,
        'Organization-owned coupon must not have ownerBranchId.',
      );
    }

    if (!Object.values(COUPON_STATUS).includes(props.status)) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.STATUS_INVALID,
        `Unsupported coupon status "${String(props.status)}".`,
      );
    }

    if (
      props.maxTotalUses !== null &&
      props.maxUsesPerCustomer !== null &&
      props.maxUsesPerCustomer > props.maxTotalUses
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        'maxUsesPerCustomer cannot exceed maxTotalUses.',
      );
    }

    if (
      !Number.isSafeInteger(props.reservedCount) ||
      props.reservedCount < 0 ||
      !Number.isSafeInteger(props.redeemedCount) ||
      props.redeemedCount < 0
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        'Coupon usage counters must be non-negative safe integers.',
      );
    }

    if (
      props.maxTotalUses !== null &&
      props.reservedCount + props.redeemedCount > props.maxTotalUses
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        'Coupon reservedCount + redeemedCount cannot exceed maxTotalUses.',
      );
    }

    if (!Number.isSafeInteger(props.version) || props.version < 1) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.VERSION_INVALID,
        'Coupon version must be a positive safe integer.',
      );
    }

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.TIMESTAMPS_INVALID,
        'Coupon timestamps are invalid.',
      );
    }
  }

  assertCompatibleWithPromotion(promotion: Promotion): void {
    if (promotion.id !== this._promotionId) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Coupon promotionId does not match target Promotion.',
      );
    }

    if (promotion.organizationId !== this._organizationId) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Coupon and Promotion must belong to the same organization.',
      );
    }

    if (promotion.isArchived()) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
        'Cannot manage coupons on an archived Promotion.',
      );
    }

    if (!promotion.supportsCoupon()) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_PROMOTION_CHANNEL_INVALID,
        'Coupons can only be attached to promotions supporting COUPON activation.',
      );
    }

    if (
      promotion.ownerType === PROMOTION_OWNER_TYPE.BRANCH &&
      (this._ownerType !== PROMOTION_OWNER_TYPE.BRANCH ||
        this._ownerBranchId !== promotion.ownerBranchId)
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_BRANCH_SCOPE_INVALID,
        'Coupons on a branch-owned promotion must belong to that same branch.',
      );
    }

    if (
      this._branchId !== null &&
      !promotion.coversBranch(this._branchId)
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_BRANCH_SCOPE_INVALID,
        `Coupon branch "${this._branchId}" is outside the Promotion execution scope.`,
      );
    }

    if (
      this._schedule !== null &&
      !this._schedule.isContainedWithin(promotion.schedule)
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_SCHEDULE_OUTSIDE_PROMOTION,
        'Coupon validity window must be contained within its parent Promotion validity window.',
      );
    }
  }

  private assertNotArchived(): void {
    if (this._status === COUPON_STATUS.ARCHIVED) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
        'Archived coupons cannot be modified.',
      );
    }
  }

  get id(): string {
    return this._id.getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get promotionId(): string {
    return this._promotionId;
  }

  get ownerType(): PromotionOwnerType {
    return this._ownerType;
  }

  get ownerBranchId(): string | null {
    return this._ownerBranchId;
  }

  get branchId(): string | null {
    return this._branchId;
  }

  get code(): CouponCode {
    return this._code;
  }

  get status(): CouponStatus {
    return this._status;
  }

  get schedule(): ScheduleWindow | null {
    return this._schedule;
  }

  get maxTotalUses(): number | null {
    return this._maxTotalUses;
  }

  get maxUsesPerCustomer(): number | null {
    return this._maxUsesPerCustomer;
  }

  get reservedCount(): number {
    return this._reservedCount;
  }

  get redeemedCount(): number {
    return this._redeemedCount;
  }

  get version(): number {
    return this._version;
  }

  get createdByUserId(): string | null {
    return this._createdByUserId;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt);
  }

  isArchived(): boolean {
    return this._status === COUPON_STATUS.ARCHIVED;
  }

  isEnabled(): boolean {
    return this._status === COUPON_STATUS.ENABLED;
  }

  appliesToBranch(branchId: string): boolean {
    if (this._branchId === null) {
      return true;
    }
    return this._branchId === branchId.trim();
  }

  hasAvailableTotalCapacity(activeTotalCount?: number): boolean {
    if (this._maxTotalUses === null) {
      return true;
    }
    const used =
      activeTotalCount !== undefined
        ? activeTotalCount
        : this._reservedCount + this._redeemedCount;
    return used < this._maxTotalUses;
  }

  update(input: UpdateCouponInput): void {
    this.assertNotArchived();

    const nextStartsAt =
      input.startsAt !== undefined
        ? input.startsAt
        : (this._schedule?.startsAt ?? null);
    const nextEndsAt =
      input.endsAt !== undefined
        ? input.endsAt
        : (this._schedule?.endsAt ?? null);

    const nextSchedule = Coupon.buildOptionalSchedule(nextStartsAt, nextEndsAt);

    const nextMaxTotalUses =
      input.maxTotalUses !== undefined
        ? Coupon.normalizePositiveOptionalInt(
            input.maxTotalUses,
            'maxTotalUses',
          )
        : this._maxTotalUses;

    const nextMaxUsesPerCustomer =
      input.maxUsesPerCustomer !== undefined
        ? Coupon.normalizePositiveOptionalInt(
            input.maxUsesPerCustomer,
            'maxUsesPerCustomer',
          )
        : this._maxUsesPerCustomer;

    const nextProps: CouponProps = {
      id: this._id,
      organizationId: this._organizationId,
      promotionId: this._promotionId,
      ownerType: this._ownerType,
      ownerBranchId: this._ownerBranchId,
      branchId: this._branchId,
      code: this._code,
      status: this._status,
      schedule: nextSchedule,
      maxTotalUses: nextMaxTotalUses,
      maxUsesPerCustomer: nextMaxUsesPerCustomer,
      reservedCount: this._reservedCount,
      redeemedCount: this._redeemedCount,
      version: this._version,
      createdByUserId: this._createdByUserId,
      createdAt: this._createdAt,
      updatedAt: input.now ? new Date(input.now) : new Date(),
    };

    Coupon.validate(nextProps);

    this._schedule = nextProps.schedule;
    this._maxTotalUses = nextProps.maxTotalUses;
    this._maxUsesPerCustomer = nextProps.maxUsesPerCustomer;
    this._updatedAt = nextProps.updatedAt;
  }

  enable(now: Date = new Date()): void {
    if (this._status === COUPON_STATUS.ARCHIVED) {
      throw new PromotionStateTransitionError(
        'Archived coupons cannot be enabled.',
      );
    }
    if (this._status === COUPON_STATUS.ENABLED) {
      return;
    }
    this._status = COUPON_STATUS.ENABLED;
    this._updatedAt = new Date(now);
  }

  pause(now: Date = new Date()): void {
    if (this._status === COUPON_STATUS.ARCHIVED) {
      throw new PromotionStateTransitionError(
        'Archived coupons cannot be paused.',
      );
    }
    if (this._status === COUPON_STATUS.PAUSED) {
      return;
    }
    this._status = COUPON_STATUS.PAUSED;
    this._updatedAt = new Date(now);
  }

  archive(now: Date = new Date()): void {
    if (this._status === COUPON_STATUS.ARCHIVED) {
      return;
    }
    this._status = COUPON_STATUS.ARCHIVED;
    this._updatedAt = new Date(now);
  }

  pullDomainEvents(): readonly PromotionDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents.length = 0;
    return Object.freeze(events);
  }
}
