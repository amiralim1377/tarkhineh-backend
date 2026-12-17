import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import {
  COUPON_USAGE_STATUS,
  type CouponUsageStatus,
} from '../types/coupon-usage-status.type.js';
import {
  PROMOTION_USAGE_ACTIVATION_CHANNEL,
  type PromotionUsageActivationChannel,
} from '../types/promotion-usage-activation-channel.type.js';
import { MonetaryAmount } from '../value-objects/monetary-amount.vo.js';

export type PromotionUsageStatus = CouponUsageStatus;
export const PROMOTION_USAGE_STATUS = COUPON_USAGE_STATUS;

export interface CreatePromotionReservationInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly couponId?: string | null;
  readonly customerId?: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId?: string | null;
  readonly discountAmountInToman?: number | null;
  readonly expiresAt: Date;
  readonly now?: Date;
}

export interface ReconstitutePromotionUsageInput {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly couponId: string | null;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly status: PromotionUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
  readonly redeemedAt: Date | null;
  readonly releasedAt: Date | null;
  readonly releaseReason: string | null;
  readonly discountAmountInToman: number | null;
}

export interface PromotionReservationScopeCheck {
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly couponId: string | null;
  readonly customerId: string | null;
  readonly referenceType: string;
  readonly referenceId: string | null;
}

interface PromotionUsageProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly promotionId: string;
  readonly activationChannel: PromotionUsageActivationChannel;
  readonly couponId: string | null;
  readonly customerId: string | null;
  readonly reservationKey: string;
  readonly referenceType: string;
  readonly referenceId: string | null;
  readonly status: PromotionUsageStatus;
  readonly reservedAt: Date;
  readonly expiresAt: Date;
  readonly redeemedAt: Date | null;
  readonly releasedAt: Date | null;
  readonly releaseReason: string | null;
  readonly discountAmount: MonetaryAmount | null;
}

/**
 * Tracks individual promotional application reservations/redemptions across BOTH
 * AUTOMATIC and COUPON activation channels independently of CouponUsage.
 */
export class PromotionUsage extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _promotionId: string;
  private readonly _activationChannel: PromotionUsageActivationChannel;
  private readonly _couponId: string | null;
  private readonly _customerId: string | null;
  private readonly _reservationKey: string;
  private readonly _referenceType: string;
  private readonly _referenceId: string | null;
  private _status: PromotionUsageStatus;
  private readonly _reservedAt: Date;
  private readonly _expiresAt: Date;
  private _redeemedAt: Date | null;
  private _releasedAt: Date | null;
  private _releaseReason: string | null;
  private _discountAmount: MonetaryAmount | null;

  private constructor(props: PromotionUsageProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._promotionId = props.promotionId;
    this._activationChannel = props.activationChannel;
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

  static reserve(input: CreatePromotionReservationInput): PromotionUsage {
    const now = input.now ? new Date(input.now) : new Date();
    const id = input.id?.trim();
    if (input.id !== undefined && !id) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'PromotionUsage ID cannot be empty.',
      );
    }

    const props: PromotionUsageProps = {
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
      activationChannel: input.activationChannel,
      couponId: this.normalizeOptionalText(input.couponId),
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
      status: PROMOTION_USAGE_STATUS.RESERVED,
      reservedAt: now,
      expiresAt: new Date(input.expiresAt),
      redeemedAt: null,
      releasedAt: null,
      releaseReason: null,
      discountAmount:
        input.discountAmountInToman === undefined ||
        input.discountAmountInToman === null
          ? null
          : MonetaryAmount.fromNonNegativeToman(input.discountAmountInToman),
    };

    this.validate(props);
    return new PromotionUsage(props);
  }

  static reconstitute(input: ReconstitutePromotionUsageInput): PromotionUsage {
    const props: PromotionUsageProps = {
      id: new UniqueId(
        this.requireText(input.id, 'PromotionUsage ID is required.'),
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
      activationChannel: input.activationChannel,
      couponId: this.normalizeOptionalText(input.couponId),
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
    return new PromotionUsage(props);
  }

  private static requireText(value: string, message: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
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

  private static validate(props: PromotionUsageProps): void {
    if (!Object.values(PROMOTION_USAGE_STATUS).includes(props.status)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        `Unsupported promotion usage status "${String(props.status)}".`,
      );
    }

    if (
      !Object.values(PROMOTION_USAGE_ACTIVATION_CHANNEL).includes(
        props.activationChannel,
      )
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        `Unsupported activation channel "${String(props.activationChannel)}".`,
      );
    }

    if (
      props.activationChannel === PROMOTION_USAGE_ACTIVATION_CHANNEL.AUTOMATIC &&
      props.couponId !== null
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        'AUTOMATIC promotion usage must not specify a couponId.',
      );
    }

    if (
      props.activationChannel === PROMOTION_USAGE_ACTIVATION_CHANNEL.COUPON &&
      props.couponId === null
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        'COUPON promotion usage requires a couponId.',
      );
    }

    if (
      !(props.reservedAt instanceof Date) ||
      Number.isNaN(props.reservedAt.getTime()) ||
      !(props.expiresAt instanceof Date) ||
      Number.isNaN(props.expiresAt.getTime()) ||
      props.expiresAt.getTime() <= props.reservedAt.getTime()
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        'Promotion reservation expiresAt must be later than reservedAt.',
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

  get activationChannel(): PromotionUsageActivationChannel {
    return this._activationChannel;
  }

  get couponId(): string | null {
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

  get status(): PromotionUsageStatus {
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

  matchesReservationScope(input: PromotionReservationScopeCheck): boolean {
    return (
      this._organizationId === input.organizationId.trim() &&
      this._branchId === input.branchId.trim() &&
      this._promotionId === input.promotionId.trim() &&
      this._activationChannel === input.activationChannel &&
      (this._couponId ?? null) === (input.couponId?.trim() || null) &&
      (this._customerId ?? null) === (input.customerId?.trim() || null) &&
      this._referenceType === input.referenceType.trim() &&
      (this._referenceId ?? null) === (input.referenceId?.trim() || null)
    );
  }

  isExpiredAt(now: Date): boolean {
    return (
      this._status === PROMOTION_USAGE_STATUS.RESERVED &&
      this._expiresAt.getTime() <= now.getTime()
    );
  }

  confirmRedemption(
    now: Date = new Date(),
    discountAmountInToman?: number | null,
  ): void {
    if (this._status === PROMOTION_USAGE_STATUS.REDEEMED) {
      return;
    }

    if (this._status !== PROMOTION_USAGE_STATUS.RESERVED) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        `Cannot confirm redemption for promotion usage in "${this._status}" status.`,
      );
    }

    this._status = PROMOTION_USAGE_STATUS.REDEEMED;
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
    if (this._status === PROMOTION_USAGE_STATUS.RELEASED) {
      return;
    }

    if (this._status !== PROMOTION_USAGE_STATUS.RESERVED) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        `Cannot release promotion usage in "${this._status}" status.`,
      );
    }

    this._status = PROMOTION_USAGE_STATUS.RELEASED;
    this._releasedAt = new Date(now);
    this._releaseReason = PromotionUsage.normalizeOptionalText(reason);
  }

  markExpired(now: Date = new Date()): void {
    if (this._status === PROMOTION_USAGE_STATUS.EXPIRED) {
      return;
    }

    if (this._status !== PROMOTION_USAGE_STATUS.RESERVED) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.PROMOTION_RESERVATION_INVALID,
        `Cannot expire promotion usage in "${this._status}" status.`,
      );
    }

    this._status = PROMOTION_USAGE_STATUS.EXPIRED;
    this._releasedAt = new Date(now);
    this._releaseReason = 'RESERVATION_EXPIRED';
  }
}
