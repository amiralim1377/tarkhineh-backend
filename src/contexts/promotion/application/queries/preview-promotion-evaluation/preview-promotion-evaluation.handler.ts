import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import {
  PROMOTION_EVALUATION_SERVICE,
  type PromotionEvaluationLineInput,
  type PromotionEvaluationService,
} from '../../../contracts/promotion-evaluation.contract.js';
import { InvalidPromotionDataError } from '../../../domain/errors/invalid-promotion-data.error.js';
import { PROMOTION_ERROR_CODE } from '../../../domain/errors/promotion-error-code.js';
import { PromotionBranchNotFoundError } from '../../errors/promotion-branch-not-found.error.js';
import { PromotionTargetNotFoundError } from '../../errors/promotion-target-not-found.error.js';
import {
  PROMOTION_MENU_READ_PORT,
  type PromotionMenuReadPort,
} from '../../ports/promotion-menu-read.port.js';
import {
  PreviewPromotionEvaluationQuery,
  type PreviewPromotionEvaluationResult,
} from './preview-promotion-evaluation.query.js';

@QueryHandler(PreviewPromotionEvaluationQuery)
export class PreviewPromotionEvaluationHandler
  implements
    IQueryHandler<
      PreviewPromotionEvaluationQuery,
      PreviewPromotionEvaluationResult
    >
{
  constructor(
    @Inject(PROMOTION_MENU_READ_PORT)
    private readonly menuReadPort: PromotionMenuReadPort,
    @Inject(PROMOTION_EVALUATION_SERVICE)
    private readonly evaluationService: PromotionEvaluationService,
  ) {}

  async execute(
    query: PreviewPromotionEvaluationQuery,
  ): Promise<PreviewPromotionEvaluationResult> {
    const branchId = query.input.branchId.trim();
    const branch = await this.menuReadPort.findBranchSummary(branchId);
    if (!branch) {
      throw new PromotionBranchNotFoundError(branchId);
    }

    const quantityByItemId = new Map<string, number>();
    for (const item of query.input.items) {
      const normalizedItemId = item.branchMenuItemId.trim();
      if (!normalizedItemId) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.ID_REQUIRED,
          'branchMenuItemId cannot be empty.',
        );
      }
      if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.ELIGIBILITY_RULES_INVALID,
          'Item quantity must be a positive integer.',
        );
      }
      quantityByItemId.set(
        normalizedItemId,
        (quantityByItemId.get(normalizedItemId) ?? 0) + item.quantity,
      );
    }

    const branchMenuItemIds = [...quantityByItemId.keys()];
    const offeringsById =
      branchMenuItemIds.length > 0
        ? await this.menuReadPort.findPublicBranchOfferingsByIds(
            branchMenuItemIds,
          )
        : new Map();

    const lines: PromotionEvaluationLineInput[] = [];
    let itemsSubtotalInToman = 0;

    for (const [branchMenuItemId, quantity] of quantityByItemId.entries()) {
      const offering = offeringsById.get(branchMenuItemId);
      if (!offering || offering.branchId !== branch.branchId) {
        throw new PromotionTargetNotFoundError(
          'BRANCH_MENU_ITEM',
          branchMenuItemId,
        );
      }

      const lineSubtotalInToman = offering.effectivePriceInToman * quantity;
      if (!Number.isSafeInteger(lineSubtotalInToman)) {
        throw new InvalidPromotionDataError(
          PROMOTION_ERROR_CODE.MONETARY_AMOUNT_INVALID,
          'Evaluated line subtotal exceeds safe integer bounds.',
        );
      }

      if (offering.isOrderable) {
        itemsSubtotalInToman += lineSubtotalInToman;
      }

      lines.push({
        branchMenuItemId: offering.branchMenuItemId,
        menuItemId: offering.menuItemId,
        quantity,
        isOrderable: offering.isOrderable,
      });
    }

    const evaluation = await this.evaluationService.evaluatePromotions({
      organizationId: branch.organizationId,
      branchId: branch.branchId,
      customerId: query.input.customerId,
      fulfillmentType: query.input.fulfillmentType ?? 'UNSPECIFIED',
      itemsSubtotalInToman,
      lines,
      couponCodes: query.input.couponCodes,
    });

    return {
      evaluatedAt: evaluation.evaluatedAt,
      organizationId: branch.organizationId,
      branchId: branch.branchId,
      eligibleDiscounts: evaluation.instructions,
      couponOutcomes: evaluation.couponOutcomes,
    };
  }
}
