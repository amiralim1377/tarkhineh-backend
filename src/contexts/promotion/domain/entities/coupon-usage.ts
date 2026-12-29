import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidCouponDataError } from '../errors/invalid-coupon-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  COUPON_USAGE_STATUS,
  type CouponUsageStatus,
} from '../types/coupon-usage-status.type.js';
import { MonetaryAmount } from '../value-objects/monetary-amount.vo.js';

export interface CreateCouponReservationInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly couponId: string;
  readonly customerId?: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId?: string | null;
  readonly expiresAt: Date;
  readonly now?: Date;
}

export interface ReconstituteCouponUsageInput {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly couponId: string;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly status: CouponUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
  readonly redeemedAt: Date | null;
  readonly releasedAt: Date | null;
  readonly releaseReason: string | null;
  readonly discountAmountInToman: number | null;
}

interface CouponUsageProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly couponId: string;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly status: CouponUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
  readonly redeemedAt: Date | null;
  readonly releasedAt: Date | null;
  readonly releaseReason: string | null;
  readonly discountAmount: MonetaryAmount | null;
}

export interface CouponReservationScopeCheck {
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly couponId: string;
  readonly customerId: string | null;
  readonly referenceType: string;
  readonly referenceId: string | null;
}

export class CouponUsage extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _promotionId: string;
  private readonly _couponId: string;
  private readonly _customerId: string | null;
  private readonly _reservationKey: string;
  private readonly _referenceType: string;
  private readonly _referenceId: string | null;
  private _status: CouponUsageStatus;
  private readonly _reservedAt: Date;
  private readonly _expiresAt: Date;
  private _redeemedAt: Date | null;
  private _releasedAt: Date | null;
  private _releaseReason: string | null;
  private _discountAmount: MonetaryAmount | null;

  private constructor(props: CouponUsageProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._promotionId = props.promotionId;
    this._couponId = props.couponId;
    this._customerId = props.customerId;
    this._reservationKey = props.reservationKey;
    this._referenceType = props.referenceType;
    this._referenceId = props.referenceId;
    this._status = props.status;
    this._reservedAt = new Date(props.reservedAt);
    this._expiresAt = new Date(props.expiresAt);
    this._redeemedAt = props.redeemedAt ? new Date(props.redeemedAt) : null;
    this._releasedAt = props.releasedAt ? new Date(props.releasedAt) : null;
    this._releaseReason = props.releaseReason;
    this._discountAmount = props.discountAmount;
  }

  static reserve(input: CreateCouponReservationInput): CouponUsage {
    const now = input.now ? new Date(input.now) : new Date();
    const id = input.id?.trim();
    if (input.id !== undefined && !id) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'CouponUsage ID cannot be empty.',
      );
    }

    const props: CouponUsageProps = {
      id: new UniqueId(id),
      organizationId: this.requireText(
        input.organizationId,
        'Organization ID is required.',
      ),
      branchId: this.requireText(input.branchId, 'Branch ID is required.'),
      promotionId: this.requireText(
        input.promotionId,
        'Promotion ID is required.',
      ),
      couponId: this.requireText(input.couponId, 'Coupon ID is required.'),
      customerId: this.normalizeOptionalText(input.customerId),
      reservationKey: this.requireText(
        input.reservationKey,
        'Reservation key is required.',
      ),
      referenceType: this.requireText(
        input.referenceType,
        'Reference type is required.',
      ),
      referenceId: this.normalizeOptionalText(input.referenceId),
      status: COUPON_USAGE_STATUS.RESERVED,
      reservedAt: now,
      expiresAt: new Date(input.expiresAt),
      redeemedAt: null,
      releasedAt: null,
      releaseReason: null,
      discountAmount: null,
    };

    this.validate(props);
    return new CouponUsage(props);
  }

  static reconstitute(input: ReconstituteCouponUsageInput): CouponUsage {
    const props: CouponUsageProps = {
      id: new UniqueId(
        this.requireText(input.id, 'CouponUsage ID is required.'),
      ),
      organizationId: this.requireText(
        input.organizationId,
        'Organization ID is required.',
      ),
      branchId: this.requireText(input.branchId, 'Branch ID is required.'),
      promotionId: this.requireText(
        input.promotionId,
        'Promotion ID is required.',
      ),
      couponId: this.requireText(input.couponId, 'Coupon ID is required.'),
      customerId: this.normalizeOptionalText(input.customerId),
      reservationKey: this.requireText(
        input.reservationKey,
        'Reservation key is required.',
      ),
      referenceType: this.requireText(
        input.referenceType,
        'Reference type is required.',
      ),
      referenceId: this.normalizeOptionalText(input.referenceId),
      status: input.status,
      reservedAt: input.reservedAt,
      expiresAt: input.expiresAt,
      redeemedAt: input.redeemedAt,
      releasedAt: input.releasedAt,
      releaseReason: this.normalizeOptionalText(input.releaseReason),
      discountAmount:
        input.discountAmountInToman === null
          ? null
          : MonetaryAmount.fromNonNegativeToman(input.discountAmountInToman),
    };

    this.validate(props);
    return new CouponUsage(props);
  }

  private static requireText(value: string, message: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        message,
      );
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

  private static validate(props: CouponUsageProps): void {
    if (!Object.values(COUPON_USAGE_STATUS).includes(props.status)) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        `Unsupported coupon usage status "${String(props.status)}".`,
      );
    }

    if (
      !(props.reservedAt instanceof Date) ||
      Number.isNaN(props.reservedAt.getTime()) ||
      !(props.expiresAt instanceof Date) ||
      Number.isNaN(props.expiresAt.getTime()) ||
      props.expiresAt.getTime() <= props.reservedAt.getTime()
    ) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        'Coupon reservation expiresAt must be later than reservedAt.',
      );
    }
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

  get promotionId(): string {
    return this._promotionId;
  }

  get couponId(): string {
    return this._couponId;
  }

  get customerId(): string | null {
    return this._customerId;
  }

  get reservationKey(): string {
    return this._reservationKey;
  }

  get referenceType(): string {
    return this._referenceType;
  }

  get referenceId(): string | null {
    return this._referenceId;
  }

  get status(): CouponUsageStatus {
    return this._status;
  }

  get reservedAt(): Date {
    return new Date(this._reservedAt);
  }

  get expiresAt(): Date {
    return new Date(this._expiresAt);
  }

  get redeemedAt(): Date | null {
    return this._redeemedAt ? new Date(this._redeemedAt) : null;
  }

  get releasedAt(): Date | null {
    return this._releasedAt ? new Date(this._releasedAt) : null;
  }

  get releaseReason(): string | null {
    return this._releaseReason;
  }

  get discountAmount(): MonetaryAmount | null {
    return this._discountAmount;
  }

  matchesReservationScope(input: CouponReservationScopeCheck): boolean {
    return (
      this._organizationId === input.organizationId.trim() &&
      this._branchId === input.branchId.trim() &&
      this._promotionId === input.promotionId.trim() &&
      this._couponId === input.couponId.trim() &&
      (this._customerId ?? null) === (input.customerId?.trim() || null) &&
      this._referenceType === input.referenceType.trim() &&
      (this._referenceId ?? null) === (input.referenceId?.trim() || null)
    );
  }

  isExpiredAt(now: Date): boolean {
    return (
      this._status === COUPON_USAGE_STATUS.RESERVED &&
      this._expiresAt.getTime() <= now.getTime()
    );
  }

  confirmRedemption(
    now: Date = new Date(),
    discountAmountInToman?: number | null,
  ): void {
    if (this._status === COUPON_USAGE_STATUS.REDEEMED) {
      return;
    }

    if (this._status !== COUPON_USAGE_STATUS.RESERVED) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        `Cannot confirm redemption for coupon usage in "${this._status}" status.`,
      );
    }

    this._status = COUPON_USAGE_STATUS.REDEEMED;
    this._redeemedAt = new Date(now);
    if (
      discountAmountInToman !== undefined &&
      discountAmountInToman !== null
    ) {
      this._discountAmount = MonetaryAmount.fromNonNegativeToman(
        discountAmountInToman,
      );
    }
  }

  release(now: Date = new Date(), reason: string | null = null): void {
    if (this._status === COUPON_USAGE_STATUS.RELEASED) {
      return;
    }

    if (this._status !== COUPON_USAGE_STATUS.RESERVED) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        `Cannot release coupon usage in "${this._status}" status.`,
      );
    }

    this._status = COUPON_USAGE_STATUS.RELEASED;
    this._releasedAt = new Date(now);
    this._releaseReason = CouponUsage.normalizeOptionalText(reason);
  }

  markExpired(now: Date = new Date()): void {
    if (this._status === COUPON_USAGE_STATUS.EXPIRED) {
      return;
    }

    if (this._status !== COUPON_USAGE_STATUS.RESERVED) {
      throw new InvalidCouponDataError(
        PROMOTION_ERROR_CODE.COUPON_RESERVATION_INVALID,
        `Cannot expire coupon usage in "${this._status}" status.`,
      );
    }

    this._status = COUPON_USAGE_STATUS.EXPIRED;
    this._releasedAt = new Date(now);
    this._releaseReason = 'RESERVATION_EXPIRED';
  }
}
