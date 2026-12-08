export type CustomerCartOwner = {
  readonly type: 'CUSTOMER';
  readonly customerId: string;
};

export type GuestCartOwner = {
  readonly type: 'GUEST';
  readonly guestId: string;
};

export type CartOwner = CustomerCartOwner | GuestCartOwner;
