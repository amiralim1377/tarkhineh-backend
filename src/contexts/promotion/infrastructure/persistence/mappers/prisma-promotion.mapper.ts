import type { Prisma } from '../../../../../generated/prisma/client.js';
import { Promotion } from '../../../domain/entities/promotion.entity.js';
import type { PromotionActivationMode } from '../../../domain/types/activation-mode.type.js';
import type { DiscountEffectType } from '../../../domain/types/discount-effect-type.type.js';
import type { DiscountTargetReferenceType } from '../../../domain/types/discount-target-reference-type.type.js';
import type { DiscountTargetType } from '../../../domain/types/discount-target-type.type.js';
import type { ExecutionScopeType } from '../../../domain/types/execution-scope-type.type.js';
import type { FixedDiscountApplicationBasis } from '../../../domain/types/fixed-discount-application-basis.type.js';
import type { PromotionFulfillmentType } from '../../../domain/types/fulfillment-channel.type.js';
import type { PromotionOwnerType } from '../../../domain/types/owner-type.type.js';
import type { PromotionStatus } from '../../../domain/types/promotion-status.type.js';
import type { StackingMode } from '../../../domain/types/stacking-mode.type.js';

export const promotionWithRelationsInclude = {
  branchScopes: {
    orderBy: {
      branchId: 'asc' as const,
    },
  },
  targets: {
    orderBy: [
      { referenceType: 'asc' as const },
      { referenceId: 'asc' as const },
    ],
  },
} satisfies Prisma.PromotionInclude;

export type PromotionRecord = Prisma.PromotionGetPayload<{
  include: typeof promotionWithRelationsInclude;
}>;

export function toSafeInteger(
  value: bigint | number,
  fieldName: string,
): number {
  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric)) {
    throw new RangeError(
      `Numeric column "${fieldName}" exceeds JavaScript MAX_SAFE_INTEGER.`,
    );
  }
  return numeric;
}

export function toOptionalSafeInteger(
  value: bigint | number | null,
  fieldName: string,
): number | null {
  if (value === null) {
    return null;
  }
  return toSafeInteger(value, fieldName);
}

export class PrismaPromotionMapper {
  static toDomain(record: PromotionRecord): Promotion {
    return Promotion.reconstitute({
      id: record.id,
      organizationId: record.organizationId,
      ownerType: record.ownerType as PromotionOwnerType,
      ownerBranchId: record.ownerBranchId,
      campaignId: record.campaignId,
      name: record.name,
      description: record.description,
      scopeType: record.scopeType as ExecutionScopeType,
      selectedBranchIds: record.branchScopes.map((scope) => scope.branchId),
      startsAt: record.startsAt,
      endsAt: record.endsAt,
      status: record.status as PromotionStatus,
      activationMode: record.activationMode as PromotionActivationMode,
      targetType: record.targetType as DiscountTargetType,
      targetReferences: record.targets.map((target) => ({
        referenceType: target.referenceType as DiscountTargetReferenceType,
        referenceId: target.referenceId,
      })),
      effectType: record.effectType as DiscountEffectType,
      percentageBps: record.percentageBps,
      fixedAmountInToman: toOptionalSafeInteger(
        record.fixedAmountInToman,
        'fixedAmountInToman',
      ),
      applicationBasis:
        record.applicationBasis as FixedDiscountApplicationBasis | null,
      maxDiscountAmountInToman: toOptionalSafeInteger(
        record.maxDiscountAmountInToman,
        'maxDiscountAmountInToman',
      ),
      minOrderSubtotalInToman: toOptionalSafeInteger(
        record.minOrderSubtotalInToman,
        'minOrderSubtotalInToman',
      ),
      minEligibleQuantity: record.minEligibleQuantity,
      allowedFulfillmentTypes:
        record.allowedFulfillmentTypes.length > 0
          ? (record.allowedFulfillmentTypes as PromotionFulfillmentType[])
          : null,
      priority: record.priority,
      stackingMode: record.stackingMode as StackingMode,
      exclusivityGroup: record.exclusivityGroup,
      maxTotalApplications: record.maxTotalApplications,
      maxApplicationsPerCustomer: record.maxApplicationsPerCustomer,
      reservedCount: record.reservedCount,
      redeemedCount: record.redeemedCount,
      version: record.version,
      createdByUserId: record.createdByUserId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    });
  }
}
