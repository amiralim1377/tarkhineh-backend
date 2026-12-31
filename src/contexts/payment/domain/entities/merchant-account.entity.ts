import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import {
  InvalidPaymentDataError,
  MerchantAccountCredentialRefLockedError,
} from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import {
  BRANCH_ELIGIBILITY_MODE,
  MERCHANT_ACCOUNT_ENVIRONMENT,
  MERCHANT_ACCOUNT_OWNER_TYPE,
  MERCHANT_ACCOUNT_STATUS,
  type BranchEligibilityMode,
  type MerchantAccountEnvironment,
  type MerchantAccountOwnerType,
  type MerchantAccountStatus,
} from '../types/payment.types.js';
import { CredentialSecretRef } from '../value-objects/credential-secret-ref.vo.js';
import { GatewayProviderCode } from '../value-objects/gateway-provider-code.vo.js';
import {
  assertPositiveVersion,
  assertValidPaymentTimestamp,
  normalizeRequiredPaymentText,
} from '../value-objects/payment-validation.helper.js';

export interface CreateMerchantAccountInput {
  readonly id?: UniqueId;
  readonly organizationId: string;
  readonly provider: GatewayProviderCode;
  readonly displayName: string;
  readonly environment: MerchantAccountEnvironment;
  readonly credentialSecretRef: CredentialSecretRef;
  readonly activeCredentialVersion?: number;
  readonly branchEligibilityMode?: BranchEligibilityMode;
  readonly allowedBranchIds?: readonly string[];
  readonly status?: MerchantAccountStatus;
  readonly now: Date;
}

export interface ReconstituteMerchantAccountInput {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly ownerType: MerchantAccountOwnerType;
  readonly ownerBranchId: null;
  readonly provider: GatewayProviderCode;
  readonly displayName: string;
  readonly environment: MerchantAccountEnvironment;
  readonly credentialSecretRef: CredentialSecretRef;
  readonly activeCredentialVersion?: number;
  readonly branchEligibilityMode: BranchEligibilityMode;
  readonly allowedBranchIds: readonly string[];
  readonly status: MerchantAccountStatus;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class MerchantAccount extends Entity<UniqueId> {
  private readonly _organizationId: string;
  private readonly _ownerType: MerchantAccountOwnerType;
  private readonly _ownerBranchId: null;
  private readonly _provider: GatewayProviderCode;
  private _displayName: string;
  private readonly _environment: MerchantAccountEnvironment;
  private _credentialSecretRef: CredentialSecretRef;
  private _activeCredentialVersion: number;
  private _branchEligibilityMode: BranchEligibilityMode;
  private _allowedBranchIds: readonly string[];
  private _status: MerchantAccountStatus;
  private readonly _version: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: ReconstituteMerchantAccountInput) {
    super(props.id);
    this._organizationId = props.organizationId;
    this._ownerType = props.ownerType;
    this._ownerBranchId = null;
    this._provider = props.provider;
    this._displayName = props.displayName;
    this._environment = props.environment;
    this._credentialSecretRef = props.credentialSecretRef;
    this._activeCredentialVersion = props.activeCredentialVersion ?? 1;
    this._branchEligibilityMode = props.branchEligibilityMode;
    this._allowedBranchIds = Object.freeze([...props.allowedBranchIds]);
    this._status = props.status;
    this._version = props.version;
    this._createdAt = props.createdAt;
    this._updatedAt = props.updatedAt;
  }

  static create(input: CreateMerchantAccountInput): MerchantAccount {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const branchEligibilityMode =
      input.branchEligibilityMode ?? BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES;
    const allowedBranchIds = MerchantAccount.validateBranchEligibility(
      branchEligibilityMode,
      input.allowedBranchIds ?? [],
    );
    const status = input.status ?? MERCHANT_ACCOUNT_STATUS.ACTIVE;
    if (
      !Object.values(MERCHANT_ACCOUNT_ENVIRONMENT).includes(input.environment)
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        `Invalid merchant account environment "${String(input.environment)}".`,
      );
    }
    if (!Object.values(MERCHANT_ACCOUNT_STATUS).includes(status)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        `Invalid merchant account status "${String(status)}".`,
      );
    }

    return new MerchantAccount({
      id: input.id ?? new UniqueId(),
      organizationId: normalizeRequiredPaymentText(
        input.organizationId,
        'organizationId',
        128,
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
      ),
      ownerType: MERCHANT_ACCOUNT_OWNER_TYPE.ORGANIZATION,
      ownerBranchId: null,
      provider: input.provider,
      displayName: normalizeRequiredPaymentText(
        input.displayName,
        'displayName',
        120,
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
      ),
      environment: input.environment,
      credentialSecretRef: input.credentialSecretRef,
      activeCredentialVersion: input.activeCredentialVersion ?? 1,
      branchEligibilityMode,
      allowedBranchIds,
      status,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(
    input: ReconstituteMerchantAccountInput,
  ): MerchantAccount {
    assertPositiveVersion(input.version);
    if (input.ownerType !== MERCHANT_ACCOUNT_OWNER_TYPE.ORGANIZATION) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        'V1 Merchant Accounts must be owned by ORGANIZATION.',
      );
    }
    if (input.ownerBranchId !== null) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        'V1 Merchant Accounts cannot have an ownerBranchId.',
      );
    }
    const allowedBranchIds = MerchantAccount.validateBranchEligibility(
      input.branchEligibilityMode,
      input.allowedBranchIds,
    );

    const activeCredentialVersion = input.activeCredentialVersion ?? 1;
    if (
      !Number.isSafeInteger(activeCredentialVersion) ||
      activeCredentialVersion < 1
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        'activeCredentialVersion must be a positive safe integer.',
      );
    }

    return new MerchantAccount({
      ...input,
      activeCredentialVersion,
      allowedBranchIds,
    });
  }

  update(input: {
    readonly displayName?: string;
    readonly credentialSecretRef?: CredentialSecretRef;
    readonly hasExistingTransactions?: boolean;
    readonly branchEligibilityMode?: BranchEligibilityMode;
    readonly allowedBranchIds?: readonly string[];
    readonly status?: MerchantAccountStatus;
    readonly now: Date;
  }): void {
    const now = assertValidPaymentTimestamp(input.now, 'now');

    if (input.displayName !== undefined) {
      this._displayName = normalizeRequiredPaymentText(
        input.displayName,
        'displayName',
        120,
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
      );
    }
    if (input.credentialSecretRef !== undefined) {
      if (
        input.hasExistingTransactions &&
        input.credentialSecretRef.value !== this._credentialSecretRef.value
      ) {
        throw new MerchantAccountCredentialRefLockedError(this.id);
      }
      this._credentialSecretRef = input.credentialSecretRef;
    }
    if (
      input.branchEligibilityMode !== undefined ||
      input.allowedBranchIds !== undefined
    ) {
      const nextMode =
        input.branchEligibilityMode ?? this._branchEligibilityMode;
      const nextIds =
        input.allowedBranchIds ??
        (nextMode === BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES
          ? []
          : this._allowedBranchIds);
      this._branchEligibilityMode = nextMode;
      this._allowedBranchIds = Object.freeze(
        MerchantAccount.validateBranchEligibility(nextMode, nextIds),
      );
    }
    if (input.status !== undefined) {
      if (!Object.values(MERCHANT_ACCOUNT_STATUS).includes(input.status)) {
        throw new InvalidPaymentDataError(
          PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
          `Invalid merchant account status "${String(input.status)}".`,
        );
      }
      this._status = input.status;
    }
    this._updatedAt = now;
  }

  deactivate(nowInput: Date): void {
    this.update({ status: MERCHANT_ACCOUNT_STATUS.INACTIVE, now: nowInput });
  }

  isEligibleForBranch(branchId: string): boolean {
    if (this._branchEligibilityMode === BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES) {
      return true;
    }
    return this._allowedBranchIds.includes(branchId);
  }

  isActiveForRouting(environment: MerchantAccountEnvironment): boolean {
    return (
      this._status === MERCHANT_ACCOUNT_STATUS.ACTIVE &&
      this._environment === environment
    );
  }

  /**
   * Deactivated/suspended accounts remain authorized for verification,
   * inquiry, reconciliation, and refund execution of historical attempts.
   */
  isUsableForHistoricalOperations(): boolean {
    return true;
  }

  private static validateBranchEligibility(
    mode: BranchEligibilityMode,
    branchIds: readonly string[],
  ): readonly string[] {
    if (!Object.values(BRANCH_ELIGIBILITY_MODE).includes(mode)) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        `Invalid branchEligibilityMode "${String(mode)}".`,
      );
    }

    const deduped = [
      ...new Set(
        branchIds.map((id) =>
          normalizeRequiredPaymentText(
            id,
            'allowedBranchId',
            128,
            PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
          ),
        ),
      ),
    ].sort();

    if (mode === BRANCH_ELIGIBILITY_MODE.ALL_BRANCHES && deduped.length > 0) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        'allowedBranchIds must be empty when branchEligibilityMode is ALL_BRANCHES.',
      );
    }

    if (
      mode === BRANCH_ELIGIBILITY_MODE.SELECTED_BRANCHES &&
      deduped.length === 0
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        'allowedBranchIds must contain at least one branch when branchEligibilityMode is SELECTED_BRANCHES.',
      );
    }

    return deduped;
  }

  rotateCredentialVersion(input: {
    readonly nextVersion?: number;
    readonly now: Date;
  }): number {
    const now = assertValidPaymentTimestamp(input.now, 'now');
    const nextVersion = input.nextVersion ?? this._activeCredentialVersion + 1;
    if (
      !Number.isSafeInteger(nextVersion) ||
      nextVersion <= this._activeCredentialVersion
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.MERCHANT_ACCOUNT_INVALID,
        `Rotated credential version (${nextVersion}) must exceed active version (${this._activeCredentialVersion}).`,
      );
    }
    this._activeCredentialVersion = nextVersion;
    this._updatedAt = now;
    return this._activeCredentialVersion;
  }

  get id(): string {
    return this.getId().getValue();
  }

  get organizationId(): string {
    return this._organizationId;
  }

  get ownerType(): MerchantAccountOwnerType {
    return this._ownerType;
  }

  get ownerBranchId(): null {
    return this._ownerBranchId;
  }

  get provider(): GatewayProviderCode {
    return this._provider;
  }

  get displayName(): string {
    return this._displayName;
  }

  get environment(): MerchantAccountEnvironment {
    return this._environment;
  }

  get credentialSecretRef(): CredentialSecretRef {
    return this._credentialSecretRef;
  }

  get activeCredentialVersion(): number {
    return this._activeCredentialVersion;
  }

  get branchEligibilityMode(): BranchEligibilityMode {
    return this._branchEligibilityMode;
  }

  get allowedBranchIds(): readonly string[] {
    return this._allowedBranchIds;
  }

  get status(): MerchantAccountStatus {
    return this._status;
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
