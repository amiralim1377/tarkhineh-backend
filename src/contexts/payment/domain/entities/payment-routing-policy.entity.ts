import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import {
  ROUTING_CONFIGURATION_MODE,
  ROUTING_POLICY_OWNER_TYPE,
  ROUTING_SELECTION_MODE,
  ROUTING_STRATEGY,
  type RoutingConfigurationMode,
  type RoutingPolicyOwnerType,
  type RoutingSelectionMode,
  type RoutingStrategy,
} from '../types/payment.types.js';
import {
  assertPositiveVersion,
  assertValidPaymentTimestamp,
  normalizeRequiredPaymentText,
} from '../value-objects/payment-validation.helper.js';
import { RoutingEntry } from '../value-objects/routing-entry.vo.js';

export interface ReconstitutePaymentRoutingPolicyInput {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly ownerType: RoutingPolicyOwnerType;
  readonly ownerBranchId: string | null;
  readonly configurationMode: RoutingConfigurationMode;
  readonly selectionMode: RoutingSelectionMode;
  readonly routingStrategy: RoutingStrategy;
  readonly entries: readonly RoutingEntry[];
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class PaymentRoutingPolicy extends Entity<UniqueId> {
  private readonly _organizationId: string;
  private readonly _ownerType: RoutingPolicyOwnerType;
  private readonly _ownerBranchId: string | null;
  private _configurationMode: RoutingConfigurationMode;
  private _selectionMode: RoutingSelectionMode;
  private readonly _routingStrategy: RoutingStrategy;
  private _entries: readonly RoutingEntry[];
  private readonly _version: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: ReconstitutePaymentRoutingPolicyInput) {
    super(props.id);
    this._organizationId = props.organizationId;
    this._ownerType = props.ownerType;
    this._ownerBranchId = props.ownerBranchId;
    this._configurationMode = props.configurationMode;
    this._selectionMode = props.selectionMode;
    this._routingStrategy = props.routingStrategy;
    this._entries = Object.freeze([...props.entries]);
    this._version = props.version;
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  static createOrganizationPolicy(input: {
    readonly id?: UniqueId;
    readonly organizationId: string;
    readonly selectionMode: RoutingSelectionMode;
    readonly entries: readonly RoutingEntry[];
    readonly now: Date;
  }): PaymentRoutingPolicy {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    PaymentRoutingPolicy.validateSelectionAndEntries(
      ROUTING_POLICY_OWNER_TYPE.ORGANIZATION,
      ROUTING_CONFIGURATION_MODE.DEFAULT,
      input.selectionMode,
      input.entries,
    );

    return new PaymentRoutingPolicy({
      id: input.id ?? new UniqueId(),
      organizationId: normalizeRequiredPaymentText(
        input.organizationId,
        'organizationId',
        128,
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
      ),
      ownerType: ROUTING_POLICY_OWNER_TYPE.ORGANIZATION,
      ownerBranchId: null,
      configurationMode: ROUTING_CONFIGURATION_MODE.DEFAULT,
      selectionMode: input.selectionMode,
      routingStrategy: ROUTING_STRATEGY.PRIORITY_AND_HEALTH,
      entries: input.entries,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  static createBranchPolicy(input: {
    readonly id?: UniqueId;
    readonly organizationId: string;
    readonly branchId: string;
    readonly configurationMode: 'INHERIT' | 'OVERRIDE';
    readonly selectionMode: RoutingSelectionMode;
    readonly entries: readonly RoutingEntry[];
    readonly now: Date;
  }): PaymentRoutingPolicy {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    PaymentRoutingPolicy.validateSelectionAndEntries(
      ROUTING_POLICY_OWNER_TYPE.BRANCH,
      input.configurationMode,
      input.selectionMode,
      input.entries,
    );

    return new PaymentRoutingPolicy({
      id: input.id ?? new UniqueId(),
      organizationId: normalizeRequiredPaymentText(
        input.organizationId,
        'organizationId',
        128,
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
      ),
      ownerType: ROUTING_POLICY_OWNER_TYPE.BRANCH,
      ownerBranchId: normalizeRequiredPaymentText(
        input.branchId,
        'branchId',
        128,
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
      ),
      configurationMode: input.configurationMode,
      selectionMode: input.selectionMode,
      routingStrategy: ROUTING_STRATEGY.PRIORITY_AND_HEALTH,
      entries: input.entries,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(
    input: ReconstitutePaymentRoutingPolicyInput,
  ): PaymentRoutingPolicy {
    assertPositiveVersion(input.version);
    PaymentRoutingPolicy.validateSelectionAndEntries(
      input.ownerType,
      input.configurationMode,
      input.selectionMode,
      input.entries,
    );
    return new PaymentRoutingPolicy(input);
  }

  updateOrganizationPolicy(input: {
    readonly selectionMode: RoutingSelectionMode;
    readonly entries: readonly RoutingEntry[];
    readonly now: Date;
  }): void {
    if (this._ownerType !== ROUTING_POLICY_OWNER_TYPE.ORGANIZATION) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        'Cannot apply organization policy update to a branch policy.',
      );
    }
    PaymentRoutingPolicy.validateSelectionAndEntries(
      this._ownerType,
      ROUTING_CONFIGURATION_MODE.DEFAULT,
      input.selectionMode,
      input.entries,
    );
    this._selectionMode = input.selectionMode;
    this._entries = Object.freeze([...input.entries]);
    this._updatedAt = assertValidPaymentTimestamp(input.now, 'now');
  }

  updateBranchPolicy(input: {
    readonly configurationMode: 'INHERIT' | 'OVERRIDE';
    readonly selectionMode: RoutingSelectionMode;
    readonly entries: readonly RoutingEntry[];
    readonly now: Date;
  }): void {
    if (this._ownerType !== ROUTING_POLICY_OWNER_TYPE.BRANCH) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        'Cannot apply branch policy update to an organization policy.',
      );
    }
    PaymentRoutingPolicy.validateSelectionAndEntries(
      this._ownerType,
      input.configurationMode,
      input.selectionMode,
      input.entries,
    );
    this._configurationMode = input.configurationMode;
    this._selectionMode = input.selectionMode;
    this._entries = Object.freeze([...input.entries]);
    this._updatedAt = assertValidPaymentTimestamp(input.now, 'now');
  }

  private static validateSelectionAndEntries(
    ownerType: RoutingPolicyOwnerType,
    configurationMode: RoutingConfigurationMode,
    selectionMode: RoutingSelectionMode,
    entries: readonly RoutingEntry[],
  ): void {
    if (!Object.values(ROUTING_SELECTION_MODE).includes(selectionMode)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        `Invalid selectionMode "${String(selectionMode)}".`,
      );
    }

    if (
      ownerType === ROUTING_POLICY_OWNER_TYPE.ORGANIZATION &&
      configurationMode !== ROUTING_CONFIGURATION_MODE.DEFAULT
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        'Organization routing policy must use DEFAULT configuration mode.',
      );
    }

    if (
      ownerType === ROUTING_POLICY_OWNER_TYPE.BRANCH &&
      configurationMode !== ROUTING_CONFIGURATION_MODE.INHERIT &&
      configurationMode !== ROUTING_CONFIGURATION_MODE.OVERRIDE
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        'Branch routing policy must use INHERIT or OVERRIDE configuration mode.',
      );
    }

    if (
      configurationMode === ROUTING_CONFIGURATION_MODE.INHERIT &&
      entries.length > 0
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        'Branch policy in INHERIT mode cannot define override entries.',
      );
    }

    const seenAccountIds = new Set<string>();
    for (const entry of entries) {
      if (!(entry instanceof RoutingEntry)) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
          'Routing entries must be RoutingEntry instances.',
        );
      }
      if (seenAccountIds.has(entry.merchantAccountId)) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
          `Duplicate merchantAccountId "${entry.merchantAccountId}" in routing policy.`,
        );
      }
      seenAccountIds.add(entry.merchantAccountId);
    }
  }

  get id(): string {
    return this.getId().getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get ownerType(): RoutingPolicyOwnerType {
    return this._ownerType;
  }

  get ownerBranchId(): string | null {
    return this._ownerBranchId;
  }

  get configurationMode(): RoutingConfigurationMode {
    return this._configurationMode;
  }

  get selectionMode(): RoutingSelectionMode {
    return this._selectionMode;
  }

  get routingStrategy(): RoutingStrategy {
    return this._routingStrategy;
  }

  get entries(): readonly RoutingEntry[] {
    return this._entries;
  }

  get version(): number {
    return this._version;
  }

  get createdAt(): Date {
    return new Date(this._createdAt.getTime());
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt.getTime());
  }
}
