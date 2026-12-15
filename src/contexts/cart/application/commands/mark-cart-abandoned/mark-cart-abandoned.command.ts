export interface MarkCartAbandonedCommandInput {
  readonly cartId: string;
}

export class MarkCartAbandonedCommand {
  constructor(public readonly input: MarkCartAbandonedCommandInput) {}
}
