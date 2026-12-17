import { InvalidPricingDataError } from '../errors/invalid-pricing-data.error.js';
import { PRICING_ERROR_CODE } from '../errors/pricing-error-code.js';

export interface ProportionalWeightEntry<TKey extends string = string> {
  readonly key: TKey;
  readonly weight: bigint;
  readonly tieBreakOrder: number;
}

/**
 * Allocates a non-negative integer Toman amount across weighted entries using
 * Hamilton's largest-remainder method with exact BigInt arithmetic so the sum
 * of allocated amounts equals `totalAmount` with zero rounding drift.
 *
 * Precondition: totalAmount <= sum(weights). When totalAmount <= sum(weights),
 * every returned allocation satisfies 0n <= allocation <= entry.weight.
 */
export class DiscountAllocationPolicy {
  static allocateProportionally<TKey extends string>(
    totalAmount: bigint,
    entries: readonly ProportionalWeightEntry<TKey>[],
  ): ReadonlyMap<TKey, bigint> {
    if (totalAmount < 0n) {
      throw new InvalidPricingDataError(
        PRICING_ERROR_CODE.MONEY_NEGATIVE_RESULT,
        'Allocated discount total cannot be negative.',
      );
    }

    const allocations = new Map<TKey, bigint>();
    if (entries.length === 0 || totalAmount === 0n) {
      for (const entry of entries) {
        allocations.set(entry.key, 0n);
      }
      return allocations;
    }

    let totalWeight = 0n;
    for (const entry of entries) {
      if (entry.weight < 0n) {
        throw new InvalidPricingDataError(
          PRICING_ERROR_CODE.MONEY_NEGATIVE_RESULT,
          'Allocation weight cannot be negative.',
        );
      }
      totalWeight += entry.weight;
      allocations.set(entry.key, 0n);
    }

    if (totalWeight === 0n) {
      return allocations;
    }

    const clampedTotal = totalAmount > totalWeight ? totalWeight : totalAmount;

    const remainders: Array<{
      readonly key: TKey;
      readonly remainder: bigint;
      readonly tieBreakOrder: number;
      readonly maxAssignable: bigint;
      readonly baseFloor: bigint;
    }> = [];

    let allocatedFloorSum = 0n;

    for (const entry of entries) {
      if (entry.weight === 0n) {
        continue;
      }

      const numerator = clampedTotal * entry.weight;
      const floorShare = numerator / totalWeight;
      const remainder = numerator % totalWeight;

      allocations.set(entry.key, floorShare);
      allocatedFloorSum += floorShare;

      if (remainder > 0n && floorShare < entry.weight) {
        remainders.push({
          key: entry.key,
          remainder,
          tieBreakOrder: entry.tieBreakOrder,
          maxAssignable: entry.weight,
          baseFloor: floorShare,
        });
      }
    }

    let leftover = clampedTotal - allocatedFloorSum;

    remainders.sort((a, b) => {
      if (a.remainder !== b.remainder) {
        return a.remainder > b.remainder ? -1 : 1;
      }
      return a.tieBreakOrder - b.tieBreakOrder;
    });

    for (const item of remainders) {
      if (leftover <= 0n) {
        break;
      }
      const current = allocations.get(item.key) ?? 0n;
      if (current < item.maxAssignable) {
        allocations.set(item.key, current + 1n);
        leftover -= 1n;
      }
    }

    return allocations;
  }
}
