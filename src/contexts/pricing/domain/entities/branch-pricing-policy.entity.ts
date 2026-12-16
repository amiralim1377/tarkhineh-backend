import { Entity } from '../../../../shared/domain/entities/entity.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';
import { RoundingPolicy } from '../policies/rounding.policy.js';
import type { ChargeApplicability } from '../types/charge-applicability.type.js';
import type { ChargeType } from '../types/charge-type.type.js';
import {
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../types/fulfillment-type.type.js';
import {
  PRICING_CURRENCY,
  type PricingCurrency,
} from '../types/pricing-currency.type.js';
import { ROUNDING_MODE, type RoundingMode } from '../types/rounding-mode.type.js';
import {
  TAX_CALCULATION_BASIS,
  type TaxCalculationBasis,
} from '../types/tax-calculation-basis.type.js';
import { AppliedCharge } from '../value-objects/applied-charge.vo.js';
import { BranchChargeRule } from '../value-objects/branch-charge-rule.vo.js';
import { Money } from '../value-objects/money.vo.js';
import { TaxRate } from '../value-objects/tax-rate.vo.js';

export interface BranchChargeRuleInput {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly applicability: ChargeApplicability;
  readonly taxable: boolean;
  readonly isEnabled: boolean;
}

export interface ExplicitChargeInput {
  readonly code: string;
  readonly type: ChargeType;
  readonly label: string;
  readonly amountInToman: number;
  readonly taxable: boolean;
}

export interface CreateBranchPricingPolicyInput {
  readonly id?: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly chargeRules?: readonly BranchChargeRuleInput[];
  readonly now?: Date;
}

export interface ReconstituteBranchPricingPolicyInput {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly currency: PricingCurrency;
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly chargeRules: readonly BranchChargeRuleInput[];
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface UpdateBranchPricingPolicyInput {
  readonly taxRateBps: number;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly chargeRules: readonly BranchChargeRuleInput[];
  readonly now?: Date;
}

interface BranchPricingPolicyProps {
  readonly id: UniqueId;
  readonly organizationId: string;
  readonly branchId: string;
  readonly currency: PricingCurrency;
  readonly taxRate: TaxRate;
  readonly taxCalculationBasis: TaxCalculationBasis;
  readonly roundingMode: RoundingMode;
  readonly chargeRules: readonly BranchChargeRule[];
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export class BranchPricingPolicy extends Entity<UniqueId> {
  private readonly _id: UniqueId;
  private readonly _organizationId: string;
  private readonly _branchId: string;
  private readonly _currency: PricingCurrency;
  private _taxRate: TaxRate;
  private _taxCalculationBasis: TaxCalculationBasis;
  private _roundingMode: RoundingMode;
  private _chargeRules: readonly BranchChargeRule[];
  private readonly _version: number;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  private constructor(props: BranchPricingPolicyProps) {
    super(props.id);
    this._id = props.id;
    this._organizationId = props.organizationId;
    this._branchId = props.branchId;
    this._currency = props.currency;
    this._taxRate = props.taxRate;
    this._taxCalculationBasis = props.taxCalculationBasis;
    this._roundingMode = props.roundingMode;
    this._chargeRules = Object.freeze([...props.chargeRules]);
    this._version = props.version;
    this._createdAt = new Date(props.createdAt);
    this._updatedAt = new Date(props.updatedAt);
  }

  /**
   * Transient zero-tax, zero-charge baseline used when a branch has not configured a policy yet.
   */
  static defaultForBranch(
    organizationId: string,
    branchId: string,
    now: Date = new Date(),
  ): BranchPricingPolicy {
    return this.create({
      organizationId,
      branchId,
      taxRateBps: 0,
      taxCalculationBasis: TAX_CALCULATION_BASIS.ITEMS_SUBTOTAL,
      roundingMode: ROUNDING_MODE.HALF_UP,
      chargeRules: [],
      now,
    });
  }

  static create(input: CreateBranchPricingPolicyInput): BranchPricingPolicy {
    const id = input.id?.trim();

    if (input.id !== undefined && !id) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.ID_REQUIRED,
        'Branch pricing policy ID cannot be empty.',
      );
    }

    const now = input.now ? new Date(input.now) : new Date();

    const props: BranchPricingPolicyProps = {
      id: new UniqueId(id),
      organizationId: this.requireText(
        input.organizationId,
        PRICING_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      branchId: this.requireText(
        input.branchId,
        PRICING_ERROR_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      currency: PRICING_CURRENCY.TOMAN,
      taxRate: TaxRate.fromBasisPoints(input.taxRateBps),
      taxCalculationBasis: input.taxCalculationBasis,
      roundingMode: input.roundingMode,
      chargeRules: this.buildChargeRules(input.chargeRules ?? []),
      version: 1,
      createdAt: now,
      updatedAt: now,
    };

    this.validate(props);

    return new BranchPricingPolicy(props);
  }

  static reconstitute(
    input: ReconstituteBranchPricingPolicyInput,
  ): BranchPricingPolicy {
    const id = this.requireText(
      input.id,
      PRICING_ERROR_CODE.ID_REQUIRED,
      'Branch pricing policy ID is required.',
    );

    const props: BranchPricingPolicyProps = {
      id: new UniqueId(id),
      organizationId: this.requireText(
        input.organizationId,
        PRICING_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID is required.',
      ),
      branchId: this.requireText(
        input.branchId,
        PRICING_ERROR_CODE.BRANCH_ID_REQUIRED,
        'Branch ID is required.',
      ),
      currency: input.currency,
      taxRate: TaxRate.fromBasisPoints(input.taxRateBps),
      taxCalculationBasis: input.taxCalculationBasis,
      roundingMode: input.roundingMode,
      chargeRules: this.buildChargeRules(input.chargeRules),
      version: input.version,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    };

    this.validate(props);

    return new BranchPricingPolicy(props);
  }

  private static requireText(
    value: string,
    code: (typeof PRICING_ERROR_CODE)[keyof typeof PRICING_ERROR_CODE],
    message: string,
  ): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new InvalidPricingDataError(code, message);
    }

    return value.trim();
  }

  private static buildChargeRules(
    inputs: readonly BranchChargeRuleInput[],
  ): readonly BranchChargeRule[] {
    if (!Array.isArray(inputs)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.LINE_ITEMS_INVALID,
        'Charge rules must be an array.',
      );
    }

    const codes = new Set<string>();
    const rules: BranchChargeRule[] = [];

    for (const input of inputs) {
      const rule = BranchChargeRule.create({
        code: input.code,
        type: input.type,
        label: input.label,
        amount: Money.fromToman(input.amountInToman),
        applicability: input.applicability,
        taxable: input.taxable,
        isEnabled: input.isEnabled,
      });

      if (codes.has(rule.code)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_CHARGE_CODE,
          `Duplicate branch charge rule code "${rule.code}".`,
        );
      }

      codes.add(rule.code);
      rules.push(rule);
    }

    return Object.freeze(rules);
  }

  private static validate(props: BranchPricingPolicyProps): void {
    if (!Object.values(PRICING_CURRENCY).includes(props.currency)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.CURRENCY_INVALID,
        `Unsupported currency "${String(props.currency)}".`,
      );
    }

    if (
      !Object.values(TAX_CALCULATION_BASIS).includes(props.taxCalculationBasis)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TAX_CALCULATION_BASIS_INVALID,
        `Unsupported tax calculation basis "${String(props.taxCalculationBasis)}".`,
      );
    }

    RoundingPolicy.assertValidMode(props.roundingMode);

    if (!Number.isSafeInteger(props.version) || props.version < 1) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.VERSION_INVALID,
        'Branch pricing policy version must be a positive safe integer.',
      );
    }

    if (
      !(props.createdAt instanceof Date) ||
      Number.isNaN(props.createdAt.getTime()) ||
      !(props.updatedAt instanceof Date) ||
      Number.isNaN(props.updatedAt.getTime()) ||
      props.createdAt.getTime() > props.updatedAt.getTime()
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TIMESTAMPS_INVALID,
        'Branch pricing policy timestamps are invalid.',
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

  get currency(): PricingCurrency {
    return this._currency;
  }

  get taxRate(): TaxRate {
    return this._taxRate;
  }

  get taxCalculationBasis(): TaxCalculationBasis {
    return this._taxCalculationBasis;
  }

  get roundingMode(): RoundingMode {
    return this._roundingMode;
  }

  get chargeRules(): readonly BranchChargeRule[] {
    return this._chargeRules;
  }

  get version(): number {
    return this._version;
  }

  get createdAt(): Date {
    return new Date(this._createdAt);
  }

  get updatedAt(): Date {
    return new Date(this._updatedAt);
  }

  updateSettings(input: UpdateBranchPricingPolicyInput): void {
    const taxRate = TaxRate.fromBasisPoints(input.taxRateBps);

    if (
      !Object.values(TAX_CALCULATION_BASIS).includes(input.taxCalculationBasis)
    ) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.TAX_CALCULATION_BASIS_INVALID,
        `Unsupported tax calculation basis "${String(input.taxCalculationBasis)}".`,
      );
    }

    RoundingPolicy.assertValidMode(input.roundingMode);

    const chargeRules = BranchPricingPolicy.buildChargeRules(input.chargeRules);

    this._taxRate = taxRate;
    this._taxCalculationBasis = input.taxCalculationBasis;
    this._roundingMode = input.roundingMode;
    this._chargeRules = chargeRules;
    this._updatedAt = input.now ? new Date(input.now) : new Date();
  }

  static validateExplicitCharges(
    explicitCharges?: readonly ExplicitChargeInput[],
  ): readonly AppliedCharge[] {
    const validated: AppliedCharge[] = [];
    const codes = new Set<string>();

    for (const explicit of explicitCharges ?? []) {
      const applied = AppliedCharge.create({
        code: explicit.code,
        type: explicit.type,
        label: explicit.label,
        amount: Money.fromToman(explicit.amountInToman),
        taxable: explicit.taxable,
      });

      if (codes.has(applied.code)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.DUPLICATE_CHARGE_CODE,
          `Duplicate explicit charge code "${applied.code}".`,
        );
      }

      codes.add(applied.code);
      validated.push(applied);
    }

    return Object.freeze(validated);
  }

  resolveApplicableCharges(input: {
    readonly fulfillmentType: FulfillmentType;
    readonly hasOrderableItems: boolean;
    readonly explicitCharges?: readonly ExplicitChargeInput[];
  }): readonly AppliedCharge[] {
    if (!Object.values(FULFILLMENT_TYPE).includes(input.fulfillmentType)) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.FULFILLMENT_TYPE_INVALID,
        `Unsupported fulfillment type "${String(input.fulfillmentType)}".`,
      );
    }

    const validatedExplicitCharges = BranchPricingPolicy.validateExplicitCharges(
      input.explicitCharges,
    );

    const configuredRuleCodes = new Set(
      this._chargeRules.map((rule) => rule.code),
    );
    for (const applied of validatedExplicitCharges) {
      if (configuredRuleCodes.has(applied.code)) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.CHARGE_OVERRIDE_FORBIDDEN,
          `Explicit charge "${applied.code}" cannot override or collide with a configured branch charge rule.`,
        );
      }
    }

    if (!input.hasOrderableItems) {
      return Object.freeze([]);
    }

    const byCode = new Map<string, AppliedCharge>();

    for (const rule of this._chargeRules) {
      if (rule.appliesTo(input.fulfillmentType, input.hasOrderableItems)) {
        byCode.set(rule.code, rule.toAppliedCharge());
      }
    }

    for (const applied of validatedExplicitCharges) {
      byCode.set(applied.code, applied);
    }

    return Object.freeze([...byCode.values()]);
  }
}
