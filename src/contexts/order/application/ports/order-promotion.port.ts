export const ORDER_PROMOTION_PORT = Symbol('ORDER_PROMOTION_PORT');

export class OrderPromotionReservationConflictPortError extends Error {
  constructor(
    readonly reservationKey: string,
    message: string,
  ) {
    super(message);
    this.name = OrderPromotionReservationConflictPortError.name;
  }
}

export class OrderPromotionReservationNotFoundPortError extends Error {
  constructor(readonly reservationKey: string) {
    super(`Promotion reservation "${reservationKey}" was not found.`);
    this.name = OrderPromotionReservationNotFoundPortError.name;
  }
}

export interface ConfirmOrderPromotionRedemptionsInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly customerId: string;
  readonly referenceId: string;
  readonly discountAmountsByPromotionId: Readonly<Record<string, number>>;
  readonly discountAmountsByCouponId: Readonly<Record<string, number>>;
  readonly now: Date;
}

export interface ReleaseOrderPromotionReservationsInput {
  readonly organizationId: string;
  readonly reservationKey: string;
  readonly customerId: string;
  readonly reason: string;
  readonly now: Date;
}

export interface OrderPromotionPort {
  confirmRedemptions(
    input: ConfirmOrderPromotionRedemptionsInput,
  ): Promise<void>;

  releaseReservations(
    input: ReleaseOrderPromotionReservationsInput,
  ): Promise<void>;
}
