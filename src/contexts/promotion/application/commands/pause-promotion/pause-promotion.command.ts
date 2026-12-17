import type { PromotionLifecycleCommandInput } from '../enable-promotion/enable-promotion.command.js';

export class PausePromotionCommand {
  constructor(readonly input: PromotionLifecycleCommandInput) {}
}
