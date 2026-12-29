import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidCampaignDataError } from '../errors/invalid-campaign-data.error.js';
import { PROMOTION_ERROR_CODE } from '../errors/promotion-error-code.js';
import { PromotionStateTransitionError } from '../errors/promotion-state-transition.error.js';
import type { PromotionDomainEvent } from '../events/promotion-domain-events.js';
import {
  CAMPAIGN_STATUS,
  type CampaignStatus,
} from '../types/campaign-status.type.js';
import type { ExecutionScopeType } from '../types/execution-scope-type.type.js';
import {
  PROMOTION_OWNER_TYPE,
  type PromotionOwnerType,
} from '../types/owner-type.type.js';
import type { ScheduleStatus } from '../types/schedule-status.type.js';
import { ExecutionScope } from '../value-objects/execution-scope.vo.js';
import { ScheduleWindow } from '../value-objects/schedule-window.vo.js';

const MAX_CAMPAIGN_NAME_LENGTH = 150;
const MAX_CAMPAIGN_DESCRIPTION_LENGTH = 1000;

export interface CreateCampaignInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId?: string | null;
  readonly name: string;
  readonly description?: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status?: 'DRAFT' | 'ENABLED';
  readonly createdByUserId?: string | null;
  readonly now?: Date;
}

export interface ReconstituteCampaignInput {
  readonly id: string;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly scopeType: ExecutionScopeType;
  readonly selectedBranchIds: readonly string[];
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: CampaignStatus;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface UpdateCampaignInput {
  readonly name?: string;
  readonly description?: string | null;
  readonly scopeType?: ExecutionScopeType;
  readonly selectedBranchIds?: readonly string[];
  readonly startsAt?: Date;
  readonly endsAt?: Date;
  readonly now?: Date;
}

interface CampaignProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly ownerType: PromotionOwnerType;
  readonly ownerBranchId: string | null;
  readonly name: string;
  readonly description: string | null;
  readonly scope: ExecutionScope;
  readonly schedule: ScheduleWindow;
  readonly status: CampaignStatus;
  readonly version: number;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class Campaign extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _ownerType: PromotionOwnerType;
  private readonly _ownerBranchId: string | null;
  private _name: string;
  private _description: string | null;
  private _scope: ExecutionScope;
  private _schedule: ScheduleWindow;
  private _status: CampaignStatus;
  private readonly _version: number;
  private readonly _createdByUserId: string | null;
  private readonly _createdAt: Date;
  private _updatedAt: Date;
  private readonly _domainEvents: PromotionDomainEvent[] = [];

  private constructor(props: CampaignProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._ownerType = props.ownerType;
    this._ownerBranchId = props.ownerBranchId;
    this._name = props.name;
    this._description = props.description;
    this._scope = props.scope;
    this._schedule = props.schedule;
    this._status = props.status;
    this._version = props.version;
    this._createdByUserId = props.createdByUserId;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  static create(input: CreateCampaignInput): Campaign {
    const id = input.id?.trim();
    if (input.id !== undefined && !id) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Campaign ID cannot be empty.',
      );
    }

    const now = input.now ? new Date(input.now) : new Date();
    const initialStatus = input.status ?? CAMPAIGN_STATUS.DRAFT;
    if (
      initialStatus !== CAMPAIGN_STATUS.DRAFT &&
      initialStatus !== CAMPAIGN_STATUS.ENABLED
    ) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.STATUS_INVALID,
        `Campaign initial status must be DRAFT or ENABLED, received "${String(initialStatus)}".`,
      );
    }

    const ownerBranchId = this.normalizeOptionalText(input.ownerBranchId);
    const scope = ExecutionScope.create({
      ownerType: input.ownerType,
      ownerBranchId,
      scopeType: input.scopeType,
      selectedBranchIds: input.selectedBranchIds,
    });

    const props: CampaignProps = {
      id: new UniqueId(id),
      organizationId: this.requireOrganizationId(input.organizationId),
      ownerType: input.ownerType,
      ownerBranchId,
      name: this.normalizeName(input.name),
      description: this.normalizeDescription(input.description),
      scope,
      schedule: ScheduleWindow.create(input.startsAt, input.endsAt),
      status: initialStatus,
      version: 1,
      createdByUserId: this.normalizeOptionalText(input.createdByUserId),
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    const campaign = new Campaign(props);
    campaign._domainEvents.push({
      eventType: 'promotion.campaign.created',
      occurredAt: now,
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      ownerType: campaign.ownerType,
      ownerBranchId: campaign.ownerBranchId,
      scopeType: campaign.scope.scopeType,
    } as PromotionDomainEvent);

    return campaign;
  }

  static reconstitute(input: ReconstituteCampaignInput): Campaign {
    const id = input.id?.trim();
    if (!id) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.ID_REQUIRED,
        'Campaign ID is required.',
      );
    }

    const ownerBranchId = this.normalizeOptionalText(input.ownerBranchId);
    const scope = ExecutionScope.create({
      ownerType: input.ownerType,
      ownerBranchId,
      scopeType: input.scopeType,
      selectedBranchIds: input.selectedBranchIds,
    });

    const props: CampaignProps = {
      id: new UniqueId(id),
      organizationId: this.requireOrganizationId(input.organizationId),
      ownerType: input.ownerType,
      ownerBranchId,
      name: this.normalizeName(input.name),
      description: this.normalizeDescription(input.description),
      scope,
      schedule: ScheduleWindow.create(input.startsAt, input.endsAt),
      status: input.status,
      version: input.version,
      createdByUserId: this.normalizeOptionalText(input.createdByUserId),
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);
    return new Campaign(props);
  }

  private static requireOrganizationId(value: string): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidCampaignDataError(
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
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.NAME_REQUIRED,
        'Campaign name is required.',
      );
    }
    const trimmed = name.trim();
    if (trimmed.length > MAX_CAMPAIGN_NAME_LENGTH) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.NAME_TOO_LONG,
        `Campaign name cannot exceed ${MAX_CAMPAIGN_NAME_LENGTH} characters.`,
      );
    }
    return trimmed;
  }

  private static normalizeDescription(value?: string | null): string | null {
    const normalized = this.normalizeOptionalText(value);
    if (normalized && normalized.length > MAX_CAMPAIGN_DESCRIPTION_LENGTH) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.DESCRIPTION_TOO_LONG,
        `Campaign description cannot exceed ${MAX_CAMPAIGN_DESCRIPTION_LENGTH} characters.`,
      );
    }
    return normalized;
  }

  private static validate(props: CampaignProps): void {
    if (!Object.values(PROMOTION_OWNER_TYPE).includes(props.ownerType)) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.OWNER_TYPE_INVALID,
        `Unsupported campaign owner type "${String(props.ownerType)}".`,
      );
    }

    if (!Object.values(CAMPAIGN_STATUS).includes(props.status)) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.STATUS_INVALID,
        `Unsupported campaign status "${String(props.status)}".`,
      );
    }

    if (!Number.isSafeInteger(props.version) || props.version < 1) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.VERSION_INVALID,
        'Campaign version must be a positive safe integer.',
      );
    }

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.TIMESTAMPS_INVALID,
        'Campaign timestamps are invalid.',
      );
    }
  }

  private assertNotArchived(): void {
    if (this._status === CAMPAIGN_STATUS.ARCHIVED) {
      throw new InvalidCampaignDataError(
        PROMOTION_ERROR_CODE.ARCHIVED_CANNOT_BE_MODIFIED,
        'Archived campaigns cannot be modified.',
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

  get status(): CampaignStatus {
    return this._status;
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
    return this._status === CAMPAIGN_STATUS.ARCHIVED;
  }

  isEnabled(): boolean {
    return this._status === CAMPAIGN_STATUS.ENABLED;
  }

  deriveScheduleStatusAt(now: Date): ScheduleStatus {
    return this._schedule.deriveStatusAt(now);
  }

  isOperationalAt(now: Date): boolean {
    return (
      this._status === CAMPAIGN_STATUS.ENABLED && this._schedule.isActiveAt(now)
    );
  }

  coversBranch(branchId: string): boolean {
    return this._scope.coversBranch(branchId);
  }

  update(input: UpdateCampaignInput): void {
    this.assertNotArchived();

    const nextName =
      input.name === undefined
        ? this._name
        : Campaign.normalizeName(input.name);
    const nextDescription =
      input.description === undefined
        ? this._description
        : Campaign.normalizeDescription(input.description);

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

    this._name = nextName;
    this._description = nextDescription;
    this._scope = nextScope;
    this._schedule = nextSchedule;
    this._updatedAt = input.now ? new Date(input.now) : new Date();
  }

  enable(now: Date = new Date()): void {
    if (this._status === CAMPAIGN_STATUS.ARCHIVED) {
      throw new PromotionStateTransitionError(
        'Archived campaigns cannot be enabled.',
      );
    }

    if (this._status === CAMPAIGN_STATUS.ENABLED) {
      return;
    }

    this._status = CAMPAIGN_STATUS.ENABLED;
    this._updatedAt = new Date(now);
    this._domainEvents.push({
      eventType: 'promotion.campaign.enabled',
      occurredAt: this._updatedAt,
      organizationId: this._organizationId,
      campaignId: this.id,
    } as PromotionDomainEvent);
  }

  pause(now: Date = new Date()): void {
    if (this._status === CAMPAIGN_STATUS.ARCHIVED) {
      throw new PromotionStateTransitionError(
        'Archived campaigns cannot be paused.',
      );
    }

    if (this._status === CAMPAIGN_STATUS.DRAFT) {
      throw new PromotionStateTransitionError(
        'Draft campaigns must be enabled before they can be paused.',
      );
    }

    if (this._status === CAMPAIGN_STATUS.PAUSED) {
      return;
    }

    this._status = CAMPAIGN_STATUS.PAUSED;
    this._updatedAt = new Date(now);
    this._domainEvents.push({
      eventType: 'promotion.campaign.paused',
      occurredAt: this._updatedAt,
      organizationId: this._organizationId,
      campaignId: this.id,
    } as PromotionDomainEvent);
  }

  archive(now: Date = new Date()): void {
    if (this._status === CAMPAIGN_STATUS.ARCHIVED) {
      return;
    }

    this._status = CAMPAIGN_STATUS.ARCHIVED;
    this._updatedAt = new Date(now);
    this._domainEvents.push({
      eventType: 'promotion.campaign.archived',
      occurredAt: this._updatedAt,
      organizationId: this._organizationId,
      campaignId: this.id,
    } as PromotionDomainEvent);
  }

  pullDomainEvents(): readonly PromotionDomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents.length = 0;
    return Object.freeze(events);
  }
}
