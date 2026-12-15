import { CartOwnerType } from '../enums/cart-owner-type.enum.js';

export type CustomerCartOwner = {
  readonly type: CartOwnerType.CUSTOMER;
  readonly customerId: string;
};

export type GuestCartOwner = {
  readonly type: CartOwnerType.GUEST;
  readonly guestId: string;
};

export type CartOwner = CustomerCartOwner | GuestCartOwner;
