import type { CouponLifecycleCommandInput } from '../enable-coupon/enable-coupon.command.js';

export class ArchiveCouponCommand {
  constructor(readonly input: CouponLifecycleCommandInput) {}
}
