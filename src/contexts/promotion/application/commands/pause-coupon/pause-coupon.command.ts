import type { CouponLifecycleCommandInput } from '../enable-coupon/enable-coupon.command.js';

export class PauseCouponCommand {
  constructor(readonly input: CouponLifecycleCommandInput) {}
}
