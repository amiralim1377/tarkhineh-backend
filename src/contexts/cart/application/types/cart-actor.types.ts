export type ResolvedCartActor =
  | {
      readonly type: 'CUSTOMER';
      readonly customerId: string;
    }
  | {
      readonly type: 'GUEST';
      readonly guestId: string;
      readonly sessionId: string;
    };

export type CartActor =
  | ResolvedCartActor
  | {
      readonly type: 'NEW_GUEST';
    };
