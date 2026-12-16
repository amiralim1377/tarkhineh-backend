import type { CartRepository } from './cart.repository.port.js';
import type { GuestCartSessionRepository } from './guest-cart-session.repository.port.js';

export const CART_UNIT_OF_WORK_PORT = Symbol('CART_UNIT_OF_WORK_PORT');
export interface CartUnitOfWorkContext {
  readonly cartRepository: CartRepository;
  readonly guestCartSessionRepository: GuestCartSessionRepository;
}

export interface CartUnitOfWork {
  execute<T>(
    operation: (context: CartUnitOfWorkContext) => Promise<T>,
  ): Promise<T>;
}
