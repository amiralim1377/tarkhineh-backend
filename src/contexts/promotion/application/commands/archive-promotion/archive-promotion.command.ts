import type { PromotionLifecycleCommandInput } from '../enable-promotion/enable-promotion.command.js';

export class ArchivePromotionCommand {
  constructor(readonly input: PromotionLifecycleCommandInput) {}
}
