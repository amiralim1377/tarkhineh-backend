import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
} from '../../../../shared/application/ports/clock.port.js';
import {
  LOGGER_PORT,
  type LoggerPort,
} from '../../../../shared/application/ports/logger.port.js';
import { UniqueId } from '../../../../shared/domain/value-objects/unique-id.vo.js';
import type {
  CalculateCartQuoteContractInput,
  IssueOrderQuoteContractInput,
  IssueOrderQuoteUsageReservationInput,
  PriceQuoteContractView,
  PricingCouponOutcomeContractView,
  PricingExplicitChargeRequest,
  PricingQuoteLineRequest,
  PricingQuoteService,
} from '../../contracts/pricing-quote.contract.js';
import type { ExplicitChargeInput } from '../../domain/entities/branch-pricing-policy.entity.js';
import { PriceQuote } from '../../domain/entities/price-quote.entity.js';
import { InvalidPricingDataError } from '../../domain/errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../../domain/errors/pricing-error-code.js';
import {
  PricingCalculationDomainService,
  type CalculatePriceQuoteLineInput,
  type PricedOfferingSource,
  type PricingDiscountInstructionInput,
} from '../../domain/services/pricing-calculation.domain-service.js';
import {
  FULFILLMENT_TYPE,
  type FulfillmentType,
} from '../../domain/types/fulfillment-type.type.js';
import { PRICE_QUOTE_STATUS } from '../../domain/types/price-quote-status.type.js';
import {
  QUOTE_PURPOSE,
  type QuotePurpose,
} from '../../domain/types/quote-purpose.type.js';
import type { AppliedPromotionSnapshot } from '../../domain/value-objects/applied-promotion-snapshot.vo.js';
import { BranchPricingPolicyNotConfiguredError } from '../errors/branch-pricing-policy-not-configured.error.js';
import { PricingBranchNotFoundError } from '../errors/pricing-branch-not-found.error.js';
import { PricingPromotionCouponRejectedError } from '../errors/pricing-promotion-coupon-rejected.error.js';
import { PricingQuoteCompensationFailedError } from '../errors/pricing-quote-compensation-failed.error.js';
import { PricingQuoteIdempotencyConflictError } from '../errors/pricing-quote-idempotency-conflict.error.js';
import { PricingReadModelMapper } from '../mappers/pricing-read-model.mapper.js';
import {
  BRANCH_PRICING_POLICY_REPOSITORY_PORT,
  type BranchPricingPolicyRepository,
} from '../ports/branch-pricing-policy.repository.port.js';
import {
  DuplicatePriceQuoteIdempotencyError,
  PRICE_QUOTE_REPOSITORY_PORT,
  type PriceQuoteRepository,
} from '../ports/price-quote.repository.port.js';
import {
  PRICING_MENU_READ_PORT,
  type PricingMenuOffering,
  type PricingMenuReadPort,
} from '../ports/pricing-menu-read.port.js';
import {
  PRICING_PROMOTION_EVALUATION_PORT,
  type PricingCouponOutcome,
  type PricingPromotionEvaluationPort,
  type ReservePricingUsageApplicationItem,
} from '../ports/pricing-promotion-evaluation.port.js';
import {
  PRICING_USAGE_COMPENSATION_REPOSITORY_PORT,
  type PricingUsageCompensationRepository,
} from '../ports/pricing-usage-compensation.repository.port.js';

export interface PreviewQuoteApplicationInput {
  readonly branchId: string;
  readonly customerId?: string | null;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly allowNonOrderableItems?: boolean;
  readonly couponCodes?: readonly string[];
  readonly items: readonly PricingQuoteLineRequest[];
}

export interface IssueQuoteApplicationInput {
  readonly branchId: string;
  readonly purpose?: QuotePurpose;
  readonly fulfillmentType?: FulfillmentType;
  readonly requestedByUserId?: string | null;
  readonly idempotencyKey?: string | null;
  readonly cartId?: string | null;
  readonly explicitCharges?: readonly ExplicitChargeInput[];
  readonly couponCodes?: readonly string[];
  readonly usageReservation?: IssueOrderQuoteUsageReservationInput;
  readonly items: readonly PricingQuoteLineRequest[];
}

@Injectable()
export class PricingQuoteApplicationService implements PricingQuoteService {
  private readonly calculationService = new PricingCalculationDomainService();

  constructor(
    @Inject(PRICING_MENU_READ_PORT)
    private readonly menuReadPort: PricingMenuReadPort,
    @Inject(BRANCH_PRICING_POLICY_REPOSITORY_PORT)
    private readonly policyRepository: BranchPricingPolicyRepository,
    @Inject(PRICE_QUOTE_REPOSITORY_PORT)
    private readonly quoteRepository: PriceQuoteRepository,
    @Inject(PRICING_PROMOTION_EVALUATION_PORT)
    private readonly promotionPort: PricingPromotionEvaluationPort,
    @Inject(PRICING_USAGE_COMPENSATION_REPOSITORY_PORT)
    private readonly compensationRepository: PricingUsageCompensationRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
    @Inject(LOGGER_PORT)
    private readonly logger: LoggerPort,
  ) {}

  createEmptyQuote(): PriceQuoteContractView {
    return PricingReadModelMapper.toQuoteContractView(
      PriceQuote.empty(this.clock.now()),
    );
  }

  async calculateCartQuote(
    input: CalculateCartQuoteContractInput,
  ): Promise<PriceQuoteContractView> {
    if (input.branchId === null && input.items.length === 0) {
      return this.createEmptyQuote();
    }

    const now = this.clock.now();
    const branchId = input.branchId;
    const fulfillmentType = input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;
    const itemIds = input.items.map((item) => item.branchMenuItemId);

    const [offeringsById, branchSummary, branchPolicy] = await Promise.all([
      itemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(itemIds)
        : Promise.resolve(new Map<string, PricingMenuOffering>()),
      branchId !== null
        ? this.menuReadPort.findBranchSummary(branchId)
        : Promise.resolve(null),
      branchId !== null
        ? this.policyRepository.findByBranchId(branchId)
        : Promise.resolve(null),
    ]);

    const lineInputs = this.toCalculationLineInputs(input.items, offeringsById);

    let discountInstructions: readonly PricingDiscountInstructionInput[] = [];
    let couponOutcomes: readonly PricingCouponOutcome[] = [];

    if (branchId !== null && branchSummary !== null) {
      const baseEval = this.calculationService.resolveEvaluationContext({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        allowNonOrderableItems: true,
        lines: lineInputs,
      });

      if (baseEval.orderableItemsCount > 0 || input.couponCodes?.length) {
        const promoEval = await this.promotionPort.evaluatePromotions({
          organizationId: branchSummary.organizationId,
          branchId: branchSummary.branchId,
          fulfillmentType,
          customerId: input.customerId ?? null,
          itemsSubtotalInToman: baseEval.itemsSubtotalInToman,
          lines: baseEval.lines,
          couponCodes: input.couponCodes,
          evaluatedAt: now,
        });
        discountInstructions = promoEval.instructions;
        couponOutcomes = promoEval.couponOutcomes;
      }
    }

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary?.organizationId ?? null,
      branchId,
      purpose: QUOTE_PURPOSE.CART_PREVIEW,
      fulfillmentType,
      cartId: input.cartId ?? null,
      allowNonOrderableItems: true,
      lines: lineInputs,
      branchPolicy,
      discountInstructions,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now,
    });

    return PricingReadModelMapper.toQuoteContractView(
      quote,
      this.reconcileAndSanitizeCouponOutcomes(
        couponOutcomes,
        quote.breakdown.appliedPromotions,
      ),
    );
  }

  async previewQuote(
    input: PreviewQuoteApplicationInput,
  ): Promise<PriceQuoteContractView> {
    if (input.purpose === QUOTE_PURPOSE.ORDER_CHECKOUT) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUOTE_PURPOSE_INVALID,
        'ORDER_CHECKOUT quotes must be issued through the authoritative quote issuance flow.',
      );
    }

    const now = this.clock.now();
    const branchId = input.branchId.trim();
    const fulfillmentType = input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;
    const allowNonOrderableItems = input.allowNonOrderableItems ?? false;
    const itemIds = input.items.map((item) => item.branchMenuItemId);

    const [branchSummary, offeringsById, branchPolicy] = await Promise.all([
      this.menuReadPort.findBranchSummary(branchId),
      itemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(itemIds)
        : Promise.resolve(new Map<string, PricingMenuOffering>()),
      this.policyRepository.findByBranchId(branchId),
    ]);

    if (!branchSummary) {
      throw new PricingBranchNotFoundError(branchId);
    }

    const lineInputs = this.toCalculationLineInputs(input.items, offeringsById);

    const baseEval = this.calculationService.resolveEvaluationContext({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      allowNonOrderableItems,
      lines: lineInputs,
    });

    let discountInstructions: readonly PricingDiscountInstructionInput[] = [];
    let couponOutcomes: readonly PricingCouponOutcome[] = [];

    if (baseEval.orderableItemsCount > 0 || input.couponCodes?.length) {
      const promoEval = await this.promotionPort.evaluatePromotions({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        fulfillmentType,
        customerId: input.customerId ?? null,
        itemsSubtotalInToman: baseEval.itemsSubtotalInToman,
        lines: baseEval.lines,
        couponCodes: input.couponCodes,
        evaluatedAt: now,
      });
      discountInstructions = promoEval.instructions;
      couponOutcomes = promoEval.couponOutcomes;
    }

    const quote = this.calculationService.calculateQuote({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      purpose: input.purpose ?? QUOTE_PURPOSE.MANUAL_QUOTE,
      fulfillmentType,
      allowNonOrderableItems,
      lines: lineInputs,
      branchPolicy,
      discountInstructions,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now,
    });

    return PricingReadModelMapper.toQuoteContractView(
      quote,
      this.reconcileAndSanitizeCouponOutcomes(
        couponOutcomes,
        quote.breakdown.appliedPromotions,
      ),
    );
  }

  async issueOrderQuote(
    input: IssueOrderQuoteContractInput,
  ): Promise<PriceQuoteContractView> {
    return this.persistAuthoritativeQuote({
      branchId: input.branchId,
      purpose: QUOTE_PURPOSE.ORDER_CHECKOUT,
      fulfillmentType: input.fulfillmentType,
      requestedByUserId: input.requestedByUserId,
      idempotencyKey: input.idempotencyKey,
      cartId: input.cartId,
      explicitCharges: input.explicitCharges,
      couponCodes: input.couponCodes,
      usageReservation: input.usageReservation,
      items: input.items,
    });
  }

  async issueQuote(
    input: IssueQuoteApplicationInput,
  ): Promise<PriceQuoteContractView> {
    return this.persistAuthoritativeQuote(input);
  }

  private async persistAuthoritativeQuote(
    input: IssueQuoteApplicationInput & {
      readonly explicitCharges?: readonly PricingExplicitChargeRequest[];
    },
  ): Promise<PriceQuoteContractView> {
    const now = this.clock.now();
    const purpose = input.purpose ?? QUOTE_PURPOSE.ORDER_CHECKOUT;
    if (purpose === QUOTE_PURPOSE.CART_PREVIEW) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.QUOTE_PURPOSE_INVALID,
        'CART_PREVIEW quotes cannot be persisted through the authoritative quote issuance flow.',
      );
    }

    const branchId = input.branchId.trim();
    const fulfillmentType = input.fulfillmentType ?? FULFILLMENT_TYPE.UNSPECIFIED;
    const normalizedRequestedByUserId =
      input.requestedByUserId !== undefined && input.requestedByUserId !== null
        ? input.requestedByUserId.trim() || null
        : null;
    const normalizedCartId =
      input.cartId !== undefined && input.cartId !== null
        ? input.cartId.trim() || null
        : null;

    if (purpose === QUOTE_PURPOSE.MANUAL_QUOTE && input.couponCodes?.length) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MANUAL_QUOTE_PROMOTIONS_FORBIDDEN,
        'MANUAL_QUOTE quotes cannot accept coupon codes.',
      );
    }

    const normalizedIdempotencyKey = this.normalizeAndValidateIdempotencyKey(
      input.idempotencyKey,
      normalizedRequestedByUserId,
    );
    const requestFingerprint =
      normalizedIdempotencyKey !== null
        ? this.computeQuoteRequestFingerprint({
            purpose,
            branchId,
            fulfillmentType,
            cartId: normalizedCartId,
            couponCodes: input.couponCodes ?? [],
            explicitCharges: input.explicitCharges ?? [],
            usageReservation: input.usageReservation,
            items: input.items,
          })
        : null;

    if (
      normalizedIdempotencyKey !== null &&
      normalizedRequestedByUserId !== null
    ) {
      const existingQuote = await this.quoteRepository.findByIdempotencyKey(
        normalizedRequestedByUserId,
        normalizedIdempotencyKey,
      );
      if (existingQuote) {
        if (existingQuote.requestFingerprint !== requestFingerprint) {
          throw new PricingQuoteIdempotencyConflictError();
        }
        return PricingReadModelMapper.toQuoteContractView(
          existingQuote,
          this.reconstructAppliedCouponOutcomes(
            existingQuote.breakdown.appliedPromotions,
          ),
        );
      }
    }

    if (input.usageReservation) {
      if (
        !input.usageReservation.reservationKey?.trim() ||
        !input.usageReservation.referenceType?.trim()
      ) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.USAGE_RESERVATION_REQUIRED,
          'usageReservation.reservationKey and usageReservation.referenceType must be non-empty.',
        );
      }
    }

    const itemIds = input.items.map((item) => item.branchMenuItemId);

    const [branchSummary, offeringsById, branchPolicy] = await Promise.all([
      this.menuReadPort.findBranchSummary(branchId),
      itemIds.length > 0
        ? this.menuReadPort.findOfferingsByIds(itemIds)
        : Promise.resolve(new Map<string, PricingMenuOffering>()),
      this.policyRepository.findByBranchId(branchId),
    ]);

    if (!branchSummary) {
      throw new PricingBranchNotFoundError(branchId);
    }

    if (!branchPolicy) {
      throw new BranchPricingPolicyNotConfiguredError(branchId);
    }

    const lineInputs = this.toCalculationLineInputs(input.items, offeringsById);

    const baseEval = this.calculationService.resolveEvaluationContext({
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      allowNonOrderableItems: false,
      lines: lineInputs,
    });

    let discountInstructions: readonly PricingDiscountInstructionInput[] = [];
    let rawCouponOutcomes: readonly PricingCouponOutcome[] = [];

    if (
      purpose === QUOTE_PURPOSE.ORDER_CHECKOUT &&
      (baseEval.orderableItemsCount > 0 || input.couponCodes?.length)
    ) {
      const promoEval = await this.promotionPort.evaluatePromotions({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        fulfillmentType,
        customerId: normalizedRequestedByUserId,
        itemsSubtotalInToman: baseEval.itemsSubtotalInToman,
        lines: baseEval.lines,
        couponCodes: input.couponCodes,
        evaluatedAt: now,
      });

      for (const outcome of promoEval.couponOutcomes) {
        if (!outcome.applied && !outcome.deduplicatedWithAutomatic) {
          throw new PricingPromotionCouponRejectedError(
            outcome.submittedCode,
            this.promotionPort.sanitizePublicCouponRejectionReason(
              outcome.rejectionReason,
            ) ?? 'COUPON_NOT_APPLICABLE',
          );
        }
      }

      discountInstructions = promoEval.instructions;
      rawCouponOutcomes = promoEval.couponOutcomes;
    }

    const quoteId = new UniqueId().getValue();

    const tentativeQuote = this.calculationService.calculateQuote({
      id: quoteId,
      organizationId: branchSummary.organizationId,
      branchId: branchSummary.branchId,
      purpose,
      fulfillmentType,
      requestedByUserId: normalizedRequestedByUserId,
      cartId: normalizedCartId,
      usageReservationKey: null,
      idempotencyKey: normalizedIdempotencyKey,
      requestFingerprint,
      allowNonOrderableItems: false,
      lines: lineInputs,
      branchPolicy,
      explicitCharges: this.toExplicitCharges(input.explicitCharges),
      discountInstructions,
      status: PRICE_QUOTE_STATUS.CALCULATED,
      now,
    });

    const reconciledCouponOutcomes = this.reconcileAndSanitizeCouponOutcomes(
      rawCouponOutcomes,
      tentativeQuote.breakdown.appliedPromotions,
    );

    if (purpose === QUOTE_PURPOSE.ORDER_CHECKOUT) {
      for (const outcome of reconciledCouponOutcomes) {
        if (!outcome.applied && !outcome.deduplicatedWithAutomatic) {
          throw new PricingPromotionCouponRejectedError(
            outcome.submittedCode,
            outcome.rejectionReason ?? 'COUPON_NOT_APPLICABLE',
          );
        }
      }
    }

    const applicationsToReserve: ReservePricingUsageApplicationItem[] =
      tentativeQuote.breakdown.appliedPromotions.map((promo) => ({
        promotionId: promo.promotionId,
        activationChannel: promo.activationSource,
        couponCode: promo.couponCode,
        discountAmountInToman: promo.discountAmount.amountInToman,
      }));

    const effectiveReservation: IssueOrderQuoteUsageReservationInput | null =
      purpose === QUOTE_PURPOSE.ORDER_CHECKOUT &&
      applicationsToReserve.length > 0
        ? (input.usageReservation ?? {
            reservationKey: `price-quote:${quoteId}`,
            referenceType: 'PRICE_QUOTE',
            referenceId: quoteId,
          })
        : null;

    const quote = PriceQuote.create({
      id: tentativeQuote.id,
      organizationId: tentativeQuote.organizationId,
      branchId: tentativeQuote.branchId,
      isPolicyConfigured: tentativeQuote.isPolicyConfigured,
      purpose: tentativeQuote.purpose,
      fulfillmentType: tentativeQuote.fulfillmentType,
      requestedByUserId: tentativeQuote.requestedByUserId,
      cartId: tentativeQuote.cartId,
      usageReservationKey: effectiveReservation
        ? effectiveReservation.reservationKey.trim()
        : null,
      idempotencyKey: tentativeQuote.idempotencyKey,
      requestFingerprint: tentativeQuote.requestFingerprint,
      lines: tentativeQuote.lines,
      breakdown: tentativeQuote.breakdown,
      status: PRICE_QUOTE_STATUS.ISSUED,
      createdAt: tentativeQuote.createdAt,
    });

    let reservedKey: string | null = null;
    if (effectiveReservation && applicationsToReserve.length > 0) {
      await this.promotionPort.reserveUsages({
        organizationId: branchSummary.organizationId,
        branchId: branchSummary.branchId,
        customerId: normalizedRequestedByUserId,
        applications: applicationsToReserve,
        reservationKey: effectiveReservation.reservationKey.trim(),
        referenceType: effectiveReservation.referenceType.trim(),
        referenceId: effectiveReservation.referenceId?.trim() ?? quote.id,
        ttlSeconds: effectiveReservation.ttlSeconds,
        now,
      });
      reservedKey = effectiveReservation.reservationKey.trim();
    }

    try {
      await this.quoteRepository.save(quote);
    } catch (error) {
      const shouldReleaseAfterSaveError =
        reservedKey !== null &&
        !(
          error instanceof DuplicatePriceQuoteIdempotencyError &&
          Boolean(input.usageReservation)
        );

      if (shouldReleaseAfterSaveError && reservedKey !== null) {
        await this.compensateReservationAfterSaveFailure({
          organizationId: branchSummary.organizationId,
          quoteId: quote.id,
          reservationKey: reservedKey,
          customerId: normalizedRequestedByUserId,
          saveError: error,
          now,
        });
      }

      if (
        error instanceof DuplicatePriceQuoteIdempotencyError &&
        normalizedIdempotencyKey !== null &&
        normalizedRequestedByUserId !== null
      ) {
        const existingWinner = await this.quoteRepository.findByIdempotencyKey(
          normalizedRequestedByUserId,
          normalizedIdempotencyKey,
        );
        if (existingWinner) {
          if (existingWinner.requestFingerprint !== requestFingerprint) {
            throw new PricingQuoteIdempotencyConflictError();
          }
          return PricingReadModelMapper.toQuoteContractView(
            existingWinner,
            this.reconstructAppliedCouponOutcomes(
              existingWinner.breakdown.appliedPromotions,
            ),
          );
        }
      }

      throw error;
    }

    this.logger.info('Price quote issued', {
      event: 'pricing.quote.issued',
      context: 'pricing',
      quoteId: quote.id,
      organizationId: quote.organizationId,
      branchId: quote.branchId,
      purpose: quote.purpose,
      usageReservationKey: quote.usageReservationKey,
      discountsTotalInToman: quote.breakdown.discountsTotal.amountInToman,
      finalTotalInToman: quote.breakdown.finalTotal.amountInToman,
    });

    return PricingReadModelMapper.toQuoteContractView(
      quote,
      reconciledCouponOutcomes,
    );
  }

  private normalizeAndValidateIdempotencyKey(
    rawKey: string | null | undefined,
    requestedByUserId: string | null,
  ): string | null {
    if (rawKey === undefined || rawKey === null) {
      return null;
    }

    const trimmed = rawKey.trim();
    if (!trimmed || trimmed.length > 128) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.IDEMPOTENCY_INVALID,
        'idempotencyKey must be between 1 and 128 characters.',
      );
    }

    if (requestedByUserId === null) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.IDEMPOTENCY_INVALID,
        'requestedByUserId is required when idempotencyKey is provided.',
      );
    }

    return trimmed;
  }

  private computeQuoteRequestFingerprint(input: {
    readonly purpose: QuotePurpose;
    readonly branchId: string;
    readonly fulfillmentType: FulfillmentType;
    readonly cartId: string | null;
    readonly couponCodes: readonly string[];
    readonly explicitCharges: readonly PricingExplicitChargeRequest[];
    readonly usageReservation?: IssueOrderQuoteUsageReservationInput;
    readonly items: readonly PricingQuoteLineRequest[];
  }): string {
    const canonical = {
      purpose: input.purpose,
      branchId: input.branchId,
      fulfillmentType: input.fulfillmentType,
      cartId: input.cartId,
      couponCodes: [...input.couponCodes]
        .map((c) => c.trim().toUpperCase())
        .sort((a, b) => a.localeCompare(b)),
      explicitCharges: [...input.explicitCharges]
        .map((c) => ({
          code: c.code.trim(),
          type: c.type,
          label: c.label.trim(),
          amountInToman: c.amountInToman,
          taxable: c.taxable,
        }))
        .sort((a, b) => a.code.localeCompare(b.code)),
      usageReservationRef: input.usageReservation
        ? {
            referenceType: input.usageReservation.referenceType.trim(),
            referenceId: input.usageReservation.referenceId?.trim() ?? null,
          }
        : null,
      items: [...input.items]
        .map((i) => ({
          branchMenuItemId: i.branchMenuItemId.trim(),
          quantity: i.quantity,
        }))
        .sort((a, b) => a.branchMenuItemId.localeCompare(b.branchMenuItemId)),
    };

    return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  }

  private reconcileAndSanitizeCouponOutcomes(
    outcomes: readonly PricingCouponOutcome[],
    appliedPromotions: readonly AppliedPromotionSnapshot[],
  ): readonly PricingCouponOutcomeContractView[] {
    const appliedIds = new Set(appliedPromotions.map((p) => p.promotionId));

    return outcomes.map((outcome) => {
      const publicRejectionReason =
        this.promotionPort.sanitizePublicCouponRejectionReason(
          outcome.rejectionReason,
        );

      if (outcome.deduplicatedWithAutomatic) {
        return {
          submittedCode: outcome.submittedCode,
          normalizedCode: outcome.normalizedCode,
          couponId: outcome.couponId,
          promotionId: outcome.promotionId,
          isValid: outcome.isValid,
          applied: false,
          deduplicatedWithAutomatic:
            outcome.promotionId !== null && appliedIds.has(outcome.promotionId),
          rejectionReason: publicRejectionReason,
        };
      }

      if (
        outcome.applied &&
        (!outcome.promotionId || !appliedIds.has(outcome.promotionId))
      ) {
        return {
          submittedCode: outcome.submittedCode,
          normalizedCode: outcome.normalizedCode,
          couponId: outcome.couponId,
          promotionId: outcome.promotionId,
          isValid: outcome.isValid,
          applied: false,
          deduplicatedWithAutomatic: false,
          rejectionReason: 'COUPON_NOT_APPLICABLE',
        };
      }

      return {
        submittedCode: outcome.submittedCode,
        normalizedCode: outcome.normalizedCode,
        couponId: outcome.couponId,
        promotionId: outcome.promotionId,
        isValid: outcome.isValid,
        applied: outcome.applied,
        deduplicatedWithAutomatic: outcome.deduplicatedWithAutomatic,
        rejectionReason: publicRejectionReason,
      };
    });
  }

  private reconstructAppliedCouponOutcomes(
    appliedPromotions: readonly AppliedPromotionSnapshot[],
  ): readonly PricingCouponOutcomeContractView[] {
    return appliedPromotions
      .filter(
        (promo) =>
          promo.activationSource === 'COUPON' && promo.couponCode !== null,
      )
      .map((promo) => ({
        submittedCode: promo.couponCode!,
        normalizedCode: promo.couponCode!,
        couponId: promo.couponId,
        promotionId: promo.promotionId,
        isValid: true,
        applied: true,
        deduplicatedWithAutomatic: false,
        rejectionReason: null,
      }));
  }

  private async compensateReservationAfterSaveFailure(params: {
    readonly organizationId: string;
    readonly quoteId: string;
    readonly reservationKey: string;
    readonly customerId: string | null;
    readonly saveError: unknown;
    readonly now: Date;
  }): Promise<void> {
    try {
      await this.promotionPort.releaseUsages({
        organizationId: params.organizationId,
        reservationKey: params.reservationKey,
        customerId: params.customerId,
        reason: 'PRICE_QUOTE_SAVE_FAILED',
        now: params.now,
      });
    } catch (releaseError) {
      const originalErrorCode =
        typeof (params.saveError as { code?: unknown })?.code === 'string'
          ? String((params.saveError as { code: string }).code)
          : null;
      const lastErrorMessage =
        releaseError instanceof Error
          ? releaseError.message
          : String(releaseError);

      this.logger.error(
        'Failed to synchronously release promotion reservation after quote save failure; recording compensation',
        {
          event: 'pricing.quote.compensation.failed',
          context: 'pricing',
          quoteId: params.quoteId,
          organizationId: params.organizationId,
          reservationKey: params.reservationKey,
          originalError:
            params.saveError instanceof Error
              ? params.saveError.message
              : String(params.saveError),
          releaseError: lastErrorMessage,
        },
      );

      const compensation = await this.compensationRepository.recordFailure({
        organizationId: params.organizationId,
        quoteId: params.quoteId,
        reservationKey: params.reservationKey,
        reason: 'PRICE_QUOTE_SAVE_FAILED',
        originalErrorCode,
        lastErrorMessage,
        nextRetryAt: new Date(params.now.getTime() + 5_000),
        now: params.now,
      });

      throw new PricingQuoteCompensationFailedError(
        params.quoteId,
        params.reservationKey,
        compensation.id,
      );
    }
  }

  private toCalculationLineInputs(
    items: readonly PricingQuoteLineRequest[],
    offeringsById: ReadonlyMap<string, PricingMenuOffering>,
  ): readonly CalculatePriceQuoteLineInput[] {
    return items.map((item) => {
      const normalizedId = item.branchMenuItemId.trim();
      const offering = offeringsById.get(normalizedId);

      if (!offering) {
        return {
          branchMenuItemId: item.branchMenuItemId,
          quantity: item.quantity,
          offering: null,
        };
      }

      const source: PricedOfferingSource = {
        branchMenuItemId: offering.branchMenuItemId,
        menuItemId: offering.menuItemId,
        organizationId: offering.organizationId,
        branchId: offering.branchId,
        basePriceInToman: offering.basePriceInToman,
        priceOverrideInToman: offering.priceOverrideInToman,
        isOrderable: offering.isOrderable,
        unavailableReason: offering.unavailableReason,
      };

      return {
        branchMenuItemId: item.branchMenuItemId,
        quantity: item.quantity,
        offering: source,
      };
    });
  }

  private toExplicitCharges(
    charges?: readonly PricingExplicitChargeRequest[],
  ): readonly ExplicitChargeInput[] | undefined {
    if (!charges) {
      return undefined;
    }

    return charges.map((charge) => ({
      code: charge.code,
      type: charge.type,
      label: charge.label,
      amountInToman: charge.amountInToman,
      taxable: charge.taxable,
    }));
  }
}
