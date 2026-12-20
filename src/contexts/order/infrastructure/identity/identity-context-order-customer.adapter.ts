import { Inject, Injectable } from '@nestjs/common';

import {
  IDENTITY_ACCESS_USER_LOOKUP,
  type IdentityAccessUserLookup,
} from '../../../identity-access/contracts/user-lookup.contract.js';
import type {
  OrderCustomerIdentity,
  OrderCustomerPort,
} from '../../application/ports/order-customer.port.js';

@Injectable()
export class IdentityContextOrderCustomerAdapter
  implements OrderCustomerPort
{
  constructor(
    @Inject(IDENTITY_ACCESS_USER_LOOKUP)
    private readonly userLookup: IdentityAccessUserLookup,
  ) {}

  async findCustomerById(userId: string): Promise<OrderCustomerIdentity | null> {
    const profile = await this.userLookup.findProfileById(userId);
    if (!profile) {
      return null;
    }

    return {
      id: profile.id,
      status: profile.status,
      displayName: profile.displayName,
      phone: profile.phone,
      email: profile.email,
      emailVerified: profile.emailVerified,
    };
  }
}
