import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_DISCOUNT_APPLICATION_BASIS,
  ORDER_DISCOUNT_EFFECT_TYPE,
  ORDER_DISCOUNT_TARGET_TYPE,
  ORDER_PROMOTION_ACTIVATION_SOURCE,
  ORDER_PROMOTION_STACKING_MODE,
  type OrderDiscountApplicationBasis,
  type OrderDiscountEffectType,
  type OrderDiscountTargetType,
  type OrderPromotionActivationSource,
  type OrderPromotionStackingMode,
} from '../types/order-promotion-snapshot.type.js';
import { OrderMoney } from './order-money.vo.js';
import {
  normalizeOptionalOrderText,
  normalizeRequiredOrderText,
} from './order-validation.helper.js';

export interface OrderPromotionLineAllocationProps {
  readonly branchMenuItemId: string;
  readonly allocatedDiscount: OrderMoney;
}

export class OrderPromotionLineAllocation {
  private constructor(
    readonly branchMenuItemId: string,
    readonly allocatedDiscount: OrderMoney,
  ) {}

  static create(
    props: OrderPromotionLineAllocationProps,
  ): OrderPromotionLineAllocation {
    const branchMenuItemId = normalizeRequiredOrderText(
      props.branchMenuItemId,
      ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
      'Allocation branchMenuItemId',
    );

    if (!(props.allocatedDiscount instanceof OrderMoney)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        'allocatedDiscount must be an OrderMoney instance.',
      );
    }

    return new OrderPromotionLineAllocation(
      branchMenuItemId,
      props.allocatedDiscount,
    );
  }
}

export interface OrderAppliedPromotionSnapshotProps {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId?: string | null;
  readonly campaignName?: string | null;
  readonly activationSource: OrderPromotionActivationSource;
  readonly couponId?: string | null;
  readonly couponCode?: string | null;
  readonly targetType: OrderDiscountTargetType;
  readonly effectType: OrderDiscountEffectType;
  readonly percentageBps?: number | null;
  readonly fixedAmountInToman?: number | null;
  readonly applicationBasis?: OrderDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman?: number | null;
  readonly priority: number;
  readonly stackingMode: OrderPromotionStackingMode;
  readonly exclusivityGroup?: string | null;
  readonly discountAmount: OrderMoney;
  readonly lineAllocations: readonly OrderPromotionLineAllocation[];
}

export class OrderAppliedPromotionSnapshot {
  private constructor(
    private readonly props: {
      readonly promotionId: string;
      readonly promotionName: string;
      readonly promotionVersion: number;
      readonly campaignId: string | null;
      readonly campaignName: string | null;
      readonly activationSource: OrderPromotionActivationSource;
      readonly couponId: string | null;
      readonly couponCode: string | null;
      readonly targetType: OrderDiscountTargetType;
      readonly effectType: OrderDiscountEffectType;
      readonly percentageBps: number | null;
      readonly fixedAmountInToman: number | null;
      readonly applicationBasis: OrderDiscountApplicationBasis | null;
      readonly maxDiscountAmountInToman: number | null;
      readonly priority: number;
      readonly stackingMode: OrderPromotionStackingMode;
      readonly exclusivityGroup: string | null;
      readonly discountAmount: OrderMoney;
      readonly lineAllocations: readonly OrderPromotionLineAllocation[];
    },
  ) {}

  static create(
    props: OrderAppliedPromotionSnapshotProps,
  ): OrderAppliedPromotionSnapshot {
    const promotionId = normalizeRequiredOrderText(
      props.promotionId,
      ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
      'promotionId',
    );
    const promotionName = normalizeRequiredOrderText(
      props.promotionName,
      ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
      'promotionName',
      200,
    );

    if (!Number.isSafeInteger(props.promotionVersion) || props.promotionVersion < 1) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'promotionVersion must be a positive integer.',
      );
    }

    if (
      !Object.values(ORDER_PROMOTION_ACTIVATION_SOURCE).includes(
        props.activationSource,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid activationSource "${String(props.activationSource)}".`,
      );
    }

    if (!Object.values(ORDER_DISCOUNT_TARGET_TYPE).includes(props.targetType)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid targetType "${String(props.targetType)}".`,
      );
    }

    if (!Object.values(ORDER_DISCOUNT_EFFECT_TYPE).includes(props.effectType)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid effectType "${String(props.effectType)}".`,
      );
    }

    if (
      props.applicationBasis !== undefined &&
      props.applicationBasis !== null &&
      !Object.values(ORDER_DISCOUNT_APPLICATION_BASIS).includes(
        props.applicationBasis,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid applicationBasis "${String(props.applicationBasis)}".`,
      );
    }

    if (
      !Object.values(ORDER_PROMOTION_STACKING_MODE).includes(props.stackingMode)
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Invalid stackingMode "${String(props.stackingMode)}".`,
      );
    }

    if (!Number.isSafeInteger(props.priority)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'Promotion priority must be a safe integer.',
      );
    }

    const percentageBps = props.percentageBps ?? null;
    const fixedAmountInToman = props.fixedAmountInToman ?? null;
    const maxDiscountAmountInToman = props.maxDiscountAmountInToman ?? null;

    if (props.effectType === ORDER_DISCOUNT_EFFECT_TYPE.PERCENTAGE) {
      if (
        percentageBps === null ||
        !Number.isSafeInteger(percentageBps) ||
        percentageBps < 1 ||
        percentageBps > 10_000 ||
        fixedAmountInToman !== null
      ) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          `Percentage promotion "${promotionId}" requires percentageBps (1..10000) and null fixedAmountInToman.`,
        );
      }
    } else if (
      fixedAmountInToman === null ||
      !Number.isSafeInteger(fixedAmountInToman) ||
      fixedAmountInToman <= 0 ||
      percentageBps !== null
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `Fixed-amount promotion "${promotionId}" requires positive fixedAmountInToman and null percentageBps.`,
      );
    }

    if (
      maxDiscountAmountInToman !== null &&
      (!Number.isSafeInteger(maxDiscountAmountInToman) ||
        maxDiscountAmountInToman <= 0)
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        `maxDiscountAmountInToman on promotion "${promotionId}" must be a positive integer when provided.`,
      );
    }

    if (!(props.discountAmount instanceof OrderMoney)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.MONEY_INVALID,
        'Promotion discountAmount must be an OrderMoney instance.',
      );
    }

    const couponId = normalizeOptionalOrderText(props.couponId, 'couponId');
    const couponCode = normalizeOptionalOrderText(
      props.couponCode,
      'couponCode',
      64,
    );

    if (props.activationSource === ORDER_PROMOTION_ACTIVATION_SOURCE.COUPON) {
      if (couponId === null || couponCode === null) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          'Coupon-activated promotion snapshot requires couponId and couponCode.',
        );
      }
    } else if (couponId !== null || couponCode !== null) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
        'Automatic promotion snapshot cannot carry couponId or couponCode.',
      );
    }

    const seenLineIds = new Set<string>();
    const allocatedMoney: OrderMoney[] = [];
    for (const allocation of props.lineAllocations) {
      if (!(allocation instanceof OrderPromotionLineAllocation)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.PRICING_SNAPSHOT_INVALID,
          'lineAllocations must contain OrderPromotionLineAllocation instances.',
        );
      }

      if (seenLineIds.has(allocation.branchMenuItemId)) {
        throw new InvalidOrderDataError(
          ORDER_ERROR_CODE.DUPLICATE_LINE_ITEM,
          `Duplicate branchMenuItemId "${allocation.branchMenuItemId}" in promotion allocations.`,
        );
      }

      seenLineIds.add(allocation.branchMenuItemId);
      allocatedMoney.push(allocation.allocatedDiscount);
    }

    const allocatedSumBigInt = OrderMoney.sumBigInt(
      allocatedMoney,
      'promotionAllocatedDiscount',
    );
    if (allocatedSumBigInt !== props.discountAmount.toBigInt()) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.FINANCIAL_RECONCILIATION_FAILED,
        `Applied promotion "${promotionId}" discountAmount does not equal sum of lineAllocations.`,
      );
    }

    return new OrderAppliedPromotionSnapshot({
      promotionId,
      promotionName,
      promotionVersion: props.promotionVersion,
      campaignId: normalizeOptionalOrderText(props.campaignId, 'campaignId'),
      campaignName: normalizeOptionalOrderText(
        props.campaignName,
        'campaignName',
        200,
      ),
      activationSource: props.activationSource,
      couponId,
      couponCode,
      targetType: props.targetType,
      effectType: props.effectType,
      percentageBps: props.percentageBps ?? null,
      fixedAmountInToman: props.fixedAmountInToman ?? null,
      applicationBasis: props.applicationBasis ?? null,
      maxDiscountAmountInToman: props.maxDiscountAmountInToman ?? null,
      priority: props.priority,
      stackingMode: props.stackingMode,
      exclusivityGroup: normalizeOptionalOrderText(
        props.exclusivityGroup,
        'exclusivityGroup',
        100,
      ),
      discountAmount: props.discountAmount,
      lineAllocations: Object.freeze([...props.lineAllocations]),
    });
  }

  get promotionId(): string {
    return this.props.promotionId;
  }

  get promotionName(): string {
    return this.props.promotionName;
  }

  get promotionVersion(): number {
    return this.props.promotionVersion;
  }

  get campaignId(): string | null {
    return this.props.campaignId;
  }

  get campaignName(): string | null {
    return this.props.campaignName;
  }

  get activationSource(): OrderPromotionActivationSource {
    return this.props.activationSource;
  }

  get couponId(): string | null {
    return this.props.couponId;
  }

  get couponCode(): string | null {
    return this.props.couponCode;
  }

  get targetType(): OrderDiscountTargetType {
    return this.props.targetType;
  }

  get effectType(): OrderDiscountEffectType {
    return this.props.effectType;
  }

  get percentageBps(): number | null {
    return this.props.percentageBps;
  }

  get fixedAmountInToman(): number | null {
    return this.props.fixedAmountInToman;
  }

  get applicationBasis(): OrderDiscountApplicationBasis | null {
    return this.props.applicationBasis;
  }

  get maxDiscountAmountInToman(): number | null {
    return this.props.maxDiscountAmountInToman;
  }

  get priority(): number {
    return this.props.priority;
  }

  get stackingMode(): OrderPromotionStackingMode {
    return this.props.stackingMode;
  }

  get exclusivityGroup(): string | null {
    return this.props.exclusivityGroup;
  }

  get discountAmount(): OrderMoney {
    return this.props.discountAmount;
  }

  get lineAllocations(): readonly OrderPromotionLineAllocation[] {
    return this.props.lineAllocations;
  }
}
