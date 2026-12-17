import type {
  CartAppliedChargeReadModel,
  CartItemUnavailableReason,
  CartPricingSummaryReadModel,
} from '../read-models/cart.read-model.js';

export const CART_PRICING_PORT = Symbol('CART_PRICING_PORT');

export interface CartPricingLineInput {
  readonly branchMenuItemId: string;
  readonly quantity: number;
}

export interface CalculateCartPricingInput {
  readonly branchId: string | null;
  readonly cartId?: string | null;
  readonly customerId?: string | null;
  readonly items: readonly CartPricingLineInput[];
}

export interface CartPricedLineSnapshot {
  readonly menuItemId: string | null;
  readonly unitPriceInToman: number | null;
  readonly lineTotalInToman: number | null;
  readonly discountTotalInToman: number | null;
  readonly discountedLineTotalInToman: number | null;
  readonly isOrderable: boolean;
  readonly includedInSubtotal: boolean;
  readonly unavailableReason: CartItemUnavailableReason | null;
}

export interface CartPricingSnapshot {
  readonly summary: CartPricingSummaryReadModel;
  readonly linesByBranchMenuItemId: ReadonlyMap<
    string,
    CartPricedLineSnapshot
  >;
}

export type CartPricingChargeSnapshot = CartAppliedChargeReadModel;

export interface CartPricingPort {
  createEmptyPricing(): CartPricingSnapshot;

  calculateCartPricing(
    input: CalculateCartPricingInput,
  ): Promise<CartPricingSnapshot>;
}
