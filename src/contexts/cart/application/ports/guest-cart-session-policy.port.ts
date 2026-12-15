export const GUEST_CART_SESSION_POLICY = Symbol('GUEST_CART_SESSION_POLICY');

export interface GuestCartSessionPolicy {
  readonly ttlSeconds: number;
}
