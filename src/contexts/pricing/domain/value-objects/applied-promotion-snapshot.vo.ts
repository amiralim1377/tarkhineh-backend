import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { Money } from './money.vo.js';

export type AppliedPromotionActivationSource = 'AUTOMATIC' | 'COUPON';
export type AppliedPromotionTargetType = 'PRODUCT' | 'CATEGORY' | 'ORDER';
export type AppliedPromotionEffectType = 'PERCENTAGE' | 'FIXED_AMOUNT';
export type AppliedPromotionApplicationBasis =
  | 'PER_ELIGIBLE_UNIT'
  | 'ONCE_PER_ELIGIBLE_LINE'
  | 'ONCE_PER_ORDER';
export type AppliedPromotionStackingMode =
  | 'COMBINABLE'
  | 'EXCLUSIVE'
  | 'EXCLUSIVE_IN_GROUP';

export interface PromotionLineAllocationSnapshotProps {
  readonly branchMenuItemId: string;
  readonly allocatedDiscount: Money;
}

export class PromotionLineAllocationSnapshot {
  private constructor(
    readonly branchMenuItemId: string,
    readonly allocatedDiscount: Money,
  ) {}

  static create(
    props: PromotionLineAllocationSnapshotProps,
  ): PromotionLineAllocationSnapshot {
    const branchMenuItemId = props.branchMenuItemId?.trim();
    if (!branchMenuItemId) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BRANCH_MENU_ITEM_ID_REQUIRED,
        'branchMenuItemId is required on promotion line allocation.',
      );
    }

    if (!(props.allocatedDiscount instanceof Money)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'allocatedDiscount must be a Money instance.',
      );
    }

    return new PromotionLineAllocationSnapshot(
      branchMenuItemId,
      props.allocatedDiscount,
    );
  }
}

export interface AppliedPromotionSnapshotProps {
  readonly promotionId: string;
  readonly promotionName: string;
  readonly promotionVersion: number;
  readonly campaignId: string | null;
  readonly campaignName: string | null;
  readonly activationSource: AppliedPromotionActivationSource;
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly targetType: AppliedPromotionTargetType;
  readonly effectType: AppliedPromotionEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: AppliedPromotionApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly priority: number;
  readonly stackingMode: AppliedPromotionStackingMode;
  readonly exclusivityGroup: string | null;
  readonly discountAmount: Money;
  readonly lineAllocations: readonly PromotionLineAllocationSnapshot[];
}

export class AppliedPromotionSnapshot {
  private constructor(private readonly props: AppliedPromotionSnapshotProps) {}

  static create(
    props: AppliedPromotionSnapshotProps,
  ): AppliedPromotionSnapshot {
    const promotionId = props.promotionId?.trim();
    if (!promotionId) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.ID_REQUIRED,
        'promotionId is required on applied promotion snapshot.',
      );
    }

    const promotionName = props.promotionName?.trim();
    if (!promotionName) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        'promotionName is required on applied promotion snapshot.',
      );
    }

    if (!(props.discountAmount instanceof Money)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_INVALID,
        'discountAmount must be a Money instance.',
      );
    }

    const seenLineIds = new Set<string>();
    const allocatedAmounts: Money[] = [];
    for (const allocation of props.lineAllocations) {
      if (!(allocation instanceof PromotionLineAllocationSnapshot)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
          'lineAllocations must contain PromotionLineAllocationSnapshot instances.',
        );
      }
      if (seenLineIds.has(allocation.branchMenuItemId)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_LINE_ITEM,
          `Duplicate branchMenuItemId "${allocation.branchMenuItemId}" in promotion allocation snapshot.`,
        );
      }
      seenLineIds.add(allocation.branchMenuItemId);
      allocatedAmounts.push(allocation.allocatedDiscount);
    }

    const allocatedSum = Money.sum(
      allocatedAmounts,
      props.discountAmount.currency,
    );
    if (!props.discountAmount.equals(allocatedSum)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.BREAKDOWN_INVARIANT_VIOLATED,
        `Applied promotion "${promotionId}" discountAmount does not equal the sum of its line allocations.`,
      );
    }

    return new AppliedPromotionSnapshot({
      ...props,
      promotionId,
      promotionName,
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

  get activationSource(): AppliedPromotionActivationSource {
    return this.props.activationSource;
  }

  get couponId(): string | null {
    return this.props.couponId;
  }

  get couponCode(): string | null {
    return this.props.couponCode;
  }

  get targetType(): AppliedPromotionTargetType {
    return this.props.targetType;
  }

  get effectType(): AppliedPromotionEffectType {
    return this.props.effectType;
  }

  get percentageBps(): number | null {
    return this.props.percentageBps;
  }

  get fixedAmountInToman(): number | null {
    return this.props.fixedAmountInToman;
  }

  get applicationBasis(): AppliedPromotionApplicationBasis | null {
    return this.props.applicationBasis;
  }

  get maxDiscountAmountInToman(): number | null {
    return this.props.maxDiscountAmountInToman;
  }

  get priority(): number {
    return this.props.priority;
  }

  get stackingMode(): AppliedPromotionStackingMode {
    return this.props.stackingMode;
  }

  get exclusivityGroup(): string | null {
    return this.props.exclusivityGroup;
  }

  get discountAmount(): Money {
    return this.props.discountAmount;
  }

  get lineAllocations(): readonly PromotionLineAllocationSnapshot[] {
    return this.props.lineAllocations;
  }
}
