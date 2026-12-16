import { Command } from '@nestjs/cqrs';

export interface TransferOrganizationOwnershipResult {
  readonly organizationId: string;
  readonly ownerUserId: string;
}

export class TransferOrganizationOwnershipCommand extends Command<TransferOrganizationOwnershipResult> {
  constructor(
    public readonly actorUserId: string,
    public readonly organizationId: string,
    public readonly newOwnerUserId: string,
  ) {
    super();
  }
}
