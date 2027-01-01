import type { OrderFulfillmentType } from '../../../domain/types/order-fulfillment-type.type.js';

export interface PlaceOrderDeliveryAddressInput {
  readonly addressLine: string;
  readonly city?: string | null;
  readonly postalCode?: string | null;
  readonly unit?: string | null;
  readonly deliveryNotes?: string | null;
}

export interface PlaceOrderFromCartCommandInput {
  readonly customerId: string;
  readonly placedByUserId: string;
  readonly cartId?: string | null;
  readonly expectedBranchId?: string | null;
  readonly fulfillmentType: OrderFulfillmentType;
  readonly deliveryAddress?: PlaceOrderDeliveryAddressInput | null;
  readonly tableNumber?: string | null;
  readonly customerNote?: string | null;
  readonly contactName?: string | null;
  readonly contactPhone?: string | null;
  readonly couponCodes?: readonly string[];
  readonly expectedFinalTotalInToman?: number | null;
  readonly idempotencyKey?: string | null;
}

export class PlaceOrderFromCartCommand {
  constructor(readonly input: PlaceOrderFromCartCommandInput) {}
}
