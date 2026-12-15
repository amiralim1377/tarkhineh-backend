export interface ExpireCartCommandInput {
  readonly cartId: string;
}

export class ExpireCartCommand {
  constructor(public readonly input: ExpireCartCommandInput) {}
}
