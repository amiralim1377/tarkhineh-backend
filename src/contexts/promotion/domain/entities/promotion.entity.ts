import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidPromotionDataError } from '../errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import { PromotionStateTransitionError } from '../errors/promotion-state-transition.error.js';
import type { PromotionDomainEvent } from '../events/promotion-domain-events.js';
import {
  PROMOTION_ACTIVATION_MODE,
  type PromotionActivationMode,
} from '../types/activation-mode.type.js';
import type { DiscountEffectType } from '../types/discount-effect-type.type.js';
import type { DiscountTargetType } from '../types/discount-target-type.type.js';
import type { ExecutionScopeType } from '../types/execution-scope-type.type.js';
import type { FixedDiscountApplicationBasis } from '../types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../types/fulfillment-channel.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../types/owner-type.type.js';
import {
  PROMOTION_STATUS,
  type PromotionStatus,
} from '../types/promotion-status.type.js';
import type { ScheduleStatus } from '../types/schedule-status.type.js';
import type { StackingMode } from '../types/stacking-mode.type.js';
import { DiscountEffect } from '../value-objects/discount-effect.vo.js';
import {
  DiscountTarget,
  type DiscountTargetReference,
} from '../value-objects/discount-target.vo.js';
import { ExecutionScope } from '../value-objects/execution-scope.vo.js';
import { PromotionEligibilityRules } from '../value-objects/promotion-eligibility-rules.vo.js';
import { ScheduleWindow } from '../value-objects/schedule-window.vo.js';
import { StackingPolicy } from '../value-objects/stacking-policy.vo.js';

const MAX_PROMOTION_NAME_LENGTH = 150;
const MAX_PROMOTION_DESCRIPTION_LENGTH = 1000;

export interface CreatePromotionInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly campaignId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status?: 'DRAFT' | 'ENABLED';
  readonly activationMode: PromotionActivationMode;
  readonly targetType: DiscountTargetType;
  readonly targetReferences?: readonly DiscountTargetReference[];
  readonly effectType: DiscountEffectType;
  readonly percentageBps?: number | null;
  readonly fixedAmountInToman?: number | null;
  readonly applicationBasis?: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman?: number | null;
  readonly minOrderSubtotalInToman?: number | null;
  readonly minEligibleQuantity?: number | null;
  readonly allowedFulfillmentTypes?: readonly PromotionFulfillmentType[] | null;
  readonly priority?: number;
  readonly stackingMode: StackingMode;
  readonly exclusivityGroup?: string | null;
  readonly maxTotalApplications?: number | null;
  readonly maxApplicationsPerCustomer?: number | null;
  readonly createdByUserId?: string | null;
  readonly now?: Date;
}

export interface ReconstitutePromotionInput {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly campaignId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: PromotionStatus;
  readonly activationMode: PromotionActivationMode;
  readonly targetType: DiscountTargetType;
  readonly targetReferences: readonly DiscountTargetReference[];
  readonly effectType: DiscountEffectType;
  readonly percentageBps: number | null;
  readonly fixedAmountInToman: number | null;
  readonly applicationBasis: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman: number | null;
  readonly minOrderSubtotalInToman: number | null;
  readonly minEligibleQuantity: number | null;
  readonly allowedFulfillmentTypes: readonly PromotionFulfillmentType[] | null;
  readonly priority: number;
  readonly stackingMode: StackingMode;
  readonly exclusivityGroup: string | null;
  readonly maxTotalApplications: number | null;
  readonly maxApplicationsPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface UpdatePromotionInput {
  readonly name?: string;
  readonly description?: string | null;
  readonly scopeType?: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt?: Date;
  readonly endsAt?: Date;
  readonly activationMode?: PromotionActivationMode;
  readonly targetType?: DiscountTargetType;
  readonly targetReferences?: readonly DiscountTargetReference[];
  readonly effectType?: DiscountEffectType;
  readonly percentageBps?: number | null;
  readonly fixedAmountInToman?: number | null;
  readonly applicationBasis?: FixedDiscountApplicationBasis | null;
  readonly maxDiscountAmountInToman?: number | null;
  readonly minOrderSubtotalInToman?: number | null;
  readonly minEligibleQuantity?: number | null;
  readonly allowedFulfillmentTypes?: readonly PromotionFulfillmentType[] | null;
  readonly priority?: number;
  readonly stackingMode?: StackingMode;
  readonly exclusivityGroup?: string | null;
  readonly maxTotalApplications?: number | null;
  readonly maxApplicationsPerCustomer?: number | null;
  readonly now?: Date;
}

interface PromotionProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly campaignId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly scope: ExecutionScope;
  readonly schedule: ScheduleWindow;
  readonly status: PromotionStatus;
  readonly activationMode: PromotionActivationMode;
  readonly target: DiscountTarget;
  readonly effect: DiscountEffect;
  readonly eligibility: PromotionEligibilityRules;
  readonly stacking: StackingPolicy;
  readonly maxTotalApplications: number | null;
  readonly maxApplicationsPerCustomer: number | null;
  readonly reservedCount: number;
  readonly redeemedCount: number;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Promotion extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _ownerType: PromotionOwnerType;
  private readonly _ownerBranchId: string | null;
  private _campaignId: string | null;
  private _name: string;
  private _description: string | null;
  private _scope: ExecutionScope;
  private _schedule: ScheduleWindow;
  private _status: PromotionStatus;
  private _activationMode: PromotionActivationMode;
  private _target: DiscountTarget;
  private _effect: DiscountEffect;
  private _eligibility: PromotionEligibilityRules;
  private _stacking: StackingPolicy;
  private _maxTotalApplications: number | null;
  private _maxApplicationsPerCustomer: number | null;
  private readonly _reservedCount: number;
  private readonly _redeemedCount: number;
  private readonly _version: number;
  private readonly _createdByUserId: string | null;
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private readonly _domainEvents: PromotionDomainEvent[] = [];

  private constructor(props: PromotionProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._ownerType = props.ownerType;
    this._ownerBranchId = props.ownerBranchId;
    this._campaignId = props.campaignId;
    this._name = props.name;
    this._description = props.description;
    this._scope = props.scope;
    this._schedule = props.schedule;
    this._status = props.status;
    this._activationMode = props.activationMode;
    this._target = props.target;
    this._effect = props.effect;
    this._eligibility = props.eligibility;
    this._stacking = props.stacking;
    this._maxTotalApplications = props.maxTotalApplications;
    this._maxApplicationsPerCustomer = props.maxApplicationsPerCustomer;
    this._reservedCount = props.reservedCount;
    this._redeemedCount = props.redeemedCount;
    this._version = props.version;
    this._createdByUserId = props.createdByUserId;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  static create(input: CreatePromotionInput): Promotion {
    const id = input.id?.trim();
    if (input.id !== undefined && !id) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Promotion ID cannot be empty.',
      );
    }

    const now = input.now ? new Date(input.now) : new Date();
    const initialStatus = input.status ?? PROMOTION_STATUS.DRAFT;
    if (
      initialStatus !== PROMOTION_STATUS.DRAFT &&
      initialStatus !== PROMOTION_STATUS.ENABLED
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.STATUS_INVALID,
        `Promotion initial status must be DRAFT or ENABLED, received "${String(initialStatus)}".`,
      );
    }

    const ownerBranchId = this.normalizeOptionalText(input.ownerBranchId);
    const scope = ExecutionScope.create({
      ownerType: input.ownerType,
      ownerBranchId,
      scopeType: input.scopeType,
      selectedBranchIds: input.selectedBranchIds,
    });

    const target = DiscountTarget.create({
      targetType: input.targetType,
      references: input.targetReferences,
    });
    target.assertCompatibleWithScope(scope);

    const effect = DiscountEffect.create({
      effectType: input.effectType,
      percentageBps: input.percentageBps,
      fixedAmountInToman: input.fixedAmountInToman,
      applicationBasis: input.applicationBasis,
      maxDiscountAmountInToman: input.maxDiscountAmountInToman,
    });
    effect.assertCompatibleWithTarget(target.targetType);

    const eligibility = PromotionEligibilityRules.create({
      minOrderSubtotalInToman: input.minOrderSubtotalInToman,
      minEligibleQuantity: input.minEligibleQuantity,
      allowedFulfillmentTypes: input.allowedFulfillmentTypes,
    });

    const stacking = StackingPolicy.create({
      priority: input.priority,
      stackingMode: input.stackingMode,
      exclusivityGroup: input.exclusivityGroup,
    });

    const maxTotalApplications = this.normalizePositiveOptionalInt(
      input.maxTotalApplications,
      'maxTotalApplications',
    );
    const maxApplicationsPerCustomer = this.normalizePositiveOptionalInt(
      input.maxApplicationsPerCustomer,
      'maxApplicationsPerCustomer',
    );

    const props: PromotionProps = {
      id: new UniqueId(id),
      organizationId: this.requireOrganizationId(input.organizationId),
      ownerType: input.ownerType,
      ownerBranchId,
      campaignId: this.normalizeOptionalText(input.campaignId),
      name: this.normalizeName(input.name),
      description: this.normalizeDescription(input.description),
      scope,
      schedule: ScheduleWindow.create(input.startsAt, input.endsAt),
      status: initialStatus,
      activationMode: input.activationMode,
      target,
      effect,
      eligibility,
      stacking,
      maxTotalApplications,
      maxApplicationsPerCustomer,
      reservedCount: 0,
      redeemedCount: 0,
      version: 1,
      createdByUserId: this.normalizeOptionalText(input.createdByUserId),
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    const promotion = new Promotion(props);
    promotion._domainEvents.push({
      eventType: 'promotion.promotion.created',
      occurredAt: now,
      organizationId: promotion.organizationId,
      promotionId: promotion.id,
      campaignId: promotion.campaignId,
      ownerType: promotion.ownerType,
      ownerBranchId: promotion.ownerBranchId,
    } as PromotionDomainEvent);

    return promotion;
  }

  static reconstitute(input: ReconstitutePromotionInput): Promotion {
    const id = input.id?.trim();
    if (!id) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Promotion ID is required.',
      );
    }

    const ownerBranchId = this.normalizeOptionalText(input.ownerBranchId);
    const scope = ExecutionScope.create({
      ownerType: input.ownerType,
      ownerBranchId,
      scopeType: input.scopeType,
      selectedBranchIds: input.selectedBranchIds,
    });

    const target = DiscountTarget.create({
      targetType: input.targetType,
      references: input.targetReferences,
    });
    target.assertCompatibleWithScope(scope);

    const effect = DiscountEffect.create({
      effectType: input.effectType,
      percentageBps: input.percentageBps,
      fixedAmountInToman: input.fixedAmountInToman,
      applicationBasis: input.applicationBasis,
      maxDiscountAmountInToman: input.maxDiscountAmountInToman,
    });
    effect.assertCompatibleWithTarget(target.targetType);

    const eligibility = PromotionEligibilityRules.create({
      minOrderSubtotalInToman: input.minOrderSubtotalInToman,
      minEligibleQuantity: input.minEligibleQuantity,
      allowedFulfillmentTypes: input.allowedFulfillmentTypes,
    });

    const stacking = StackingPolicy.create({
      priority: input.priority,
      stackingMode: input.stackingMode,
      exclusivityGroup: input.exclusivityGroup,
    });

    const maxTotalApplications = this.normalizePositiveOptionalInt(
      input.maxTotalApplications,
      'maxTotalApplications',
    );
    const maxApplicationsPerCustomer = this.normalizePositiveOptionalInt(
      input.maxApplicationsPerCustomer,
      'maxApplicationsPerCustomer',
    );

    const props: PromotionProps = {
      id: new UniqueId(id),
      organizationId: this.requireOrganizationId(input.organizationId),
      ownerType: input.ownerType,
      ownerBranchId,
      campaignId: this.normalizeOptionalText(input.campaignId),
      name: this.normalizeName(input.name),
      description: this.normalizeDescription(input.description),
      scope,
      schedule: ScheduleWindow.create(input.startsAt, input.endsAt),
      status: input.status,
      activationMode: input.activationMode,
      target,
      effect,
      eligibility,
      stacking,
      maxTotalApplications,
      maxApplicationsPerCustomer,
      reservedCount: input.reservedCount,
      redeemedCount: input.redeemedCount,
      version: input.version,
      createdByUserId: this.normalizeOptionalText(input.createdByUserId),
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);
    return new Promotion(props);
  }

  private static requireOrganizationId(value: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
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

  private static normalizeName(name: string): string {
    if (typeof name !== 'string' || name.trim().length === 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.NAME_REQUIRED,
        'Promotion name is required.',
      );
    }
    const trimmed = name.trim();
    if (trimmed.length > MAX_PROMOTION_NAME_LENGTH) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.NAME_TOO_LONG,
        `Promotion name cannot exceed ${MAX_PROMOTION_NAME_LENGTH} characters.`,
      );
    }
    return trimmed;
  }

  private static normalizeDescription(value?: string | null): string | null {
    const normalized = this.normalizeOptionalText(value);
    if (normalized && normalized.length > MAX_PROMOTION_DESCRIPTION_LENGTH) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.DESCRIPTION_TOO_LONG,
        `Promotion description cannot exceed ${MAX_PROMOTION_DESCRIPTION_LENGTH} characters.`,
      );
    }
    return normalized;
  }

  private static normalizePositiveOptionalInt(
    value: number | null | undefined,
    field: string,
  ): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        `${field} must be a positive safe integer or null.`,
      );
    }
    return value;
  }

  private static validate(props: PromotionProps): void {
    if (!Object.values(PROMOTION_OWNER_TYPE).includes(props.ownerType)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.OWNER_TYPE_INVALID,
        `Unsupported promotion owner type "${String(props.ownerType)}".`,
      );
    }

    if (!Object.values(PROMOTION_STATUS).includes(props.status)) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.STATUS_INVALID,
        `Unsupported promotion status "${String(props.status)}".`,
      );
    }

    if (
      !Object.values(PROMOTION_ACTIVATION_MODE).includes(props.activationMode)
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ACTIVATION_MODE_INVALID,
        `Unsupported activation mode "${String(props.activationMode)}".`,
      );
    }

    if (
      props.activationMode === PROMOTION_ACTIVATION_MODE.AUTOMATIC &&
      (props.maxTotalApplications !== null ||
        props.maxApplicationsPerCustomer !== null)
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_REQUIRES_COUPON_CHANNEL,
        'Application usage limits in V1 require COUPON or AUTOMATIC_AND_COUPON activation mode.',
      );
    }

    if (
      props.maxTotalApplications !== null &&
      props.maxApplicationsPerCustomer !== null &&
      props.maxApplicationsPerCustomer > props.maxTotalApplications
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        'maxApplicationsPerCustomer cannot exceed maxTotalApplications.',
      );
    }

    if (
      !Number.isSafeInteger(props.reservedCount) ||
      props.reservedCount < 0 ||
      !Number.isSafeInteger(props.redeemedCount) ||
      props.redeemedCount < 0
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        'Promotion usage counters must be non-negative safe integers.',
      );
    }

    if (
      props.maxTotalApplications !== null &&
      props.reservedCount + props.redeemedCount > props.maxTotalApplications
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.USAGE_LIMIT_INVALID,
        'Promotion usage counters exceed maxTotalApplications.',
      );
    }

    if (!Number.isSafeInteger(props.version) || props.version < 1) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.VERSION_INVALID,
        'Promotion version must be a positive safe integer.',
      );
    }

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.TIMESTAMPS_INVALID,
        'Promotion timestamps are invalid.',
      );
    }
  }

  private assertNotArchived(): void {
    if (this._status === PROMOTION_STATUS.ARCHIVED) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
        'Archived promotions cannot be modified.',
      );
    }
  }

  get id(): string {
    return this._id.getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get ownerType(): PromotionOwnerType {
    return this._ownerType;
  }

  get ownerBranchId(): string | null {
    return this._ownerBranchId;
  }

  get campaignId(): string | null {
    return this._campaignId;
  }

  get name(): string {
    return this._name;
  }

  get description(): string | null {
    return this._description;
  }

  get scope(): ExecutionScope {
    return this._scope;
  }

  get schedule(): ScheduleWindow {
    return this._schedule;
  }

  get status(): PromotionStatus {
    return this._status;
  }

  get activationMode(): PromotionActivationMode {
    return this._activationMode;
  }

  get target(): DiscountTarget {
    return this._target;
  }

  get effect(): DiscountEffect {
    return this._effect;
  }

  get eligibility(): PromotionEligibilityRules {
    return this._eligibility;
  }

  get stacking(): StackingPolicy {
    return this._stacking;
  }

  get maxTotalApplications(): number | null {
    return this._maxTotalApplications;
  }

  get maxApplicationsPerCustomer(): number | null {
    return this._maxApplicationsPerCustomer;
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
    return this._status === PROMOTION_STATUS.ARCHIVED;
  }

  isEnabled(): boolean {
    return this._status === PROMOTION_STATUS.ENABLED;
  }

  supportsAutomatic(): boolean {
    return (
      this._activationMode === PROMOTION_ACTIVATION_MODE.AUTOMATIC ||
      this._activationMode === PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON
    );
  }

  supportsCoupon(): boolean {
    return (
      this._activationMode === PROMOTION_ACTIVATION_MODE.COUPON ||
      this._activationMode === PROMOTION_ACTIVATION_MODE.AUTOMATIC_AND_COUPON
    );
  }

  deriveScheduleStatusAt(now: Date): ScheduleStatus {
    return this._schedule.deriveStatusAt(now);
  }

  hasAvailableTotalCapacity(): boolean {
    if (this._maxTotalApplications === null) {
      return true;
    }
    return (
      this._reservedCount + this._redeemedCount < this._maxTotalApplications
    );
  }

  coversBranch(branchId: string): boolean {
    return this._scope.coversBranch(branchId);
  }

  attachToCampaign(campaignId: string, now: Date = new Date()): void {
    this.assertNotArchived();

    const normalizedCampaignId = campaignId?.trim();
    if (!normalizedCampaignId) {
      throw new InvalidPromotionDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Campaign ID is required to attach promotion.',
      );
    }

    this._campaignId = normalizedCampaignId;
    this._updatedAt = new Date(now);
  }

  detachFromCampaign(now: Date = new Date()): void {
    this.assertNotArchived();

    if (this._campaignId === null) {
      return;
    }

    this._campaignId = null;
    this._updatedAt = new Date(now);
  }

  update(input: UpdatePromotionInput): void {
    this.assertNotArchived();

    const nextName =
      input.name === undefined
        ? this._name
        : Promotion.normalizeName(input.name);
    const nextDescription =
      input.description === undefined
        ? this._description
        : Promotion.normalizeDescription(input.description);

    const nextScope =
      input.scopeType !== undefined || input.selectedBranchIds !== undefined
        ? ExecutionScope.create({
            ownerType: this._ownerType,
            ownerBranchId: this._ownerBranchId,
            scopeType: input.scopeType ?? this._scope.scopeType,
            selectedBranchIds:
              input.selectedBranchIds ??
              (input.scopeType === 'ALL_ORGANIZATION_BRANCHES'
                ? []
                : this._scope.selectedBranchIds),
          })
        : this._scope;

    const nextSchedule =
      input.startsAt !== undefined || input.endsAt !== undefined
        ? ScheduleWindow.create(
            input.startsAt ?? this._schedule.startsAt,
            input.endsAt ?? this._schedule.endsAt,
          )
        : this._schedule;

    const nextActivationMode = input.activationMode ?? this._activationMode;

    const nextTarget =
      input.targetType !== undefined || input.targetReferences !== undefined
        ? DiscountTarget.create({
            targetType: input.targetType ?? this._target.targetType,
            references:
              input.targetReferences ??
              (input.targetType === 'ORDER' ? [] : this._target.references),
          })
        : this._target;
    nextTarget.assertCompatibleWithScope(nextScope);

    const nextEffectType = input.effectType ?? this._effect.effectType;
    const effectSwitched = nextEffectType !== this._effect.effectType;
    const nextEffect =
      input.effectType !== undefined ||
      input.percentageBps !== undefined ||
      input.fixedAmountInToman !== undefined ||
      input.applicationBasis !== undefined ||
      input.maxDiscountAmountInToman !== undefined
        ? DiscountEffect.create({
            effectType: nextEffectType,
            percentageBps:
              input.percentageBps !== undefined
                ? input.percentageBps
                : effectSwitched && nextEffectType !== 'PERCENTAGE'
                  ? null
                  : this._effect.percentageBps,
            fixedAmountInToman:
              input.fixedAmountInToman !== undefined
                ? input.fixedAmountInToman
                : effectSwitched && nextEffectType !== 'FIXED_AMOUNT'
                  ? null
                  : (this._effect.fixedAmount?.amountInToman ?? null),
            applicationBasis:
              input.applicationBasis !== undefined
                ? input.applicationBasis
                : effectSwitched && nextEffectType !== 'FIXED_AMOUNT'
                  ? null
                  : this._effect.applicationBasis,
            maxDiscountAmountInToman:
              input.maxDiscountAmountInToman !== undefined
                ? input.maxDiscountAmountInToman
                : (this._effect.maxDiscountAmount?.amountInToman ?? null),
          })
        : this._effect;
    nextEffect.assertCompatibleWithTarget(nextTarget.targetType);

    const nextEligibility =
      input.minOrderSubtotalInToman !== undefined ||
      input.minEligibleQuantity !== undefined ||
      input.allowedFulfillmentTypes !== undefined
        ? PromotionEligibilityRules.create({
            minOrderSubtotalInToman:
              input.minOrderSubtotalInToman !== undefined
                ? input.minOrderSubtotalInToman
                : (this._eligibility.minOrderSubtotal?.amountInToman ?? null),
            minEligibleQuantity:
              input.minEligibleQuantity !== undefined
                ? input.minEligibleQuantity
                : this._eligibility.minEligibleQuantity,
            allowedFulfillmentTypes:
              input.allowedFulfillmentTypes !== undefined
                ? input.allowedFulfillmentTypes
                : this._eligibility.allowedFulfillmentTypes,
          })
        : this._eligibility;

    const nextStackingMode = input.stackingMode ?? this._stacking.stackingMode;
    const nextStacking =
      input.priority !== undefined ||
      input.stackingMode !== undefined ||
      input.exclusivityGroup !== undefined
        ? StackingPolicy.create({
            priority: input.priority ?? this._stacking.priority,
            stackingMode: nextStackingMode,
            exclusivityGroup:
              input.exclusivityGroup !== undefined
                ? input.exclusivityGroup
                : nextStackingMode !== 'EXCLUSIVE_IN_GROUP'
                  ? null
                  : this._stacking.exclusivityGroup,
          })
        : this._stacking;

    const nextMaxTotalApplications =
      input.maxTotalApplications !== undefined
        ? Promotion.normalizePositiveOptionalInt(
            input.maxTotalApplications,
            'maxTotalApplications',
          )
        : this._maxTotalApplications;
    const nextMaxApplicationsPerCustomer =
      input.maxApplicationsPerCustomer !== undefined
        ? Promotion.normalizePositiveOptionalInt(
            input.maxApplicationsPerCustomer,
            'maxApplicationsPerCustomer',
          )
        : this._maxApplicationsPerCustomer;

    const nextProps: PromotionProps = {
      id: this._id,
      organizationId: this._organizationId,
      ownerType: this._ownerType,
      ownerBranchId: this._ownerBranchId,
      campaignId: this._campaignId,
      name: nextName,
      description: nextDescription,
      scope: nextScope,
      schedule: nextSchedule,
      status: this._status,
      activationMode: nextActivationMode,
      target: nextTarget,
      effect: nextEffect,
      eligibility: nextEligibility,
      stacking: nextStacking,
      maxTotalApplications: nextMaxTotalApplications,
      maxApplicationsPerCustomer: nextMaxApplicationsPerCustomer,
      reservedCount: this._reservedCount,
      redeemedCount: this._redeemedCount,
      version: this._version,
      createdByUserId: this._createdByUserId,
      createdAt: this._createdAt,
      updatedAt: input.now ? new Date(input.now) : new Date(),
    };

    Promotion.validate(nextProps);

    this._name = nextProps.name;
    this._description = nextProps.description;
    this._scope = nextProps.scope;
    this._schedule = nextProps.schedule;
    this._activationMode = nextProps.activationMode;
    this._target = nextProps.target;
    this._effect = nextProps.effect;
    this._eligibility = nextProps.eligibility;
    this._stacking = nextProps.stacking;
    this._maxTotalApplications = nextProps.maxTotalApplications;
    this._maxApplicationsPerCustomer = nextProps.maxApplicationsPerCustomer;
    this._updatedAt = nextProps.updatedAt;
  }

  enable(now: Date = new Date()): void {
    if (this._status === PROMOTION_STATUS.ARCHIVED) {
      throw new PromotionStateTransitionError(
        'Archived promotions cannot be enabled.',
      );
    }

    if (this._status === PROMOTION_STATUS.ENABLED) {
      return;
    }

    this._status = PROMOTION_STATUS.ENABLED;
    this._updatedAt = new Date(now);
    this._domainEvents.push({
      eventType: 'promotion.promotion.enabled',
      occurredAt: this._updatedAt,
      organizationId: this._organizationId,
      promotionId: this.id,
    } as PromotionDomainEvent);
  }

  pause(now: Date = new Date()): void {
    if (this._status === PROMOTION_STATUS.ARCHIVED) {
      throw new PromotionStateTransitionError(
        'Archived promotions cannot be paused.',
      );
    }

    if (this._status === PROMOTION_STATUS.DRAFT) {
      throw new PromotionStateTransitionError(
        'Draft promotions must be enabled before they can be paused.',
      );
    }

    if (this._status === PROMOTION_STATUS.PAUSED) {
      return;
    }

    this._status = PROMOTION_STATUS.PAUSED;
    this._updatedAt = new Date(now);
    this._domainEvents.push({
      eventType: 'promotion.promotion.paused',
      occurredAt: this._updatedAt,
      organizationId: this._organizationId,
      promotionId: this.id,
    } as PromotionDomainEvent);
  }

  archive(now: Date = new Date()): void {
    if (this._status === PROMOTION_STATUS.ARCHIVED) {
      return;
    }

    this._status = PROMOTION_STATUS.ARCHIVED;
    this._updatedAt = new Date(now);
    this._domainEvents.push({
      eventType: 'promotion.promotion.archived',
      occurredAt: this._updatedAt,
      organizationId: this._organizationId,
      promotionId: this.id,
    } as PromotionDomainEvent);
  }

  pullDomainEvents(): readonly PromotionDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents.length = 0;
    return Object.freeze(events);
  }
}
