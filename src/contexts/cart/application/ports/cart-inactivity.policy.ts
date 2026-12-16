export const CART_INACTIVITY_POLICY = Symbol('CART_INACTIVITY_POLICY');

export interface CartInactivityPolicy {
  readonly ttlSeconds: number;
}
