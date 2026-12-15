import {
  CartOwnerType as PrismaCartOwnerType,
  CartStatus as PrismaCartStatus,
} from '../../../../../generated/prisma/enums.js';
import { Cart } from '../../../domain/entities/cart.js';
import { CartOwnerType } from '../../../domain/enums/cart-owner-type.enum.js';
import { CartStatus } from '../../../domain/enums/cart-status.enum.js';
import type { CartOwner } from '../../../domain/types/cart-owner.type.js';

export interface PrismaCartItemRecord {
  readonly id: string;
  readonly cartId: string;
  readonly branchMenuItemId: string;
  readonly quantity: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PrismaCartRecord {
  readonly id: string;
  readonly ownerType: PrismaCartOwnerType;
  readonly customerId: string | null;
  readonly guestId: string | null;
  readonly branchId: string | null;
  readonly status: PrismaCartStatus;
  readonly convertedToOrderId: string | null;
  readonly mergedIntoCartId: string | null;
  readonly replacedByCartId: string | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly lastActivityAt: Date;
  readonly items: readonly PrismaCartItemRecord[];
}

function mapOwnerToDomain(record: PrismaCartRecord): CartOwner {
  if (record.ownerType === PrismaCartOwnerType.CUSTOMER) {
    return {
      type: CartOwnerType.CUSTOMER,
      customerId: record.customerId ?? '',
    };
  }

  return {
    type: CartOwnerType.GUEST,
    guestId: record.guestId ?? '',
  };
}

function mapStatusToDomain(status: PrismaCartStatus): CartStatus {
  switch (status) {
    case PrismaCartStatus.ACTIVE:
      return CartStatus.ACTIVE;
    case PrismaCartStatus.CONVERTED:
      return CartStatus.CONVERTED;
    case PrismaCartStatus.MERGED:
      return CartStatus.MERGED;
    case PrismaCartStatus.REPLACED:
      return CartStatus.REPLACED;
    case PrismaCartStatus.EXPIRED:
      return CartStatus.EXPIRED;
    case PrismaCartStatus.ABANDONED:
      return CartStatus.ABANDONED;
  }
}

export class PrismaCartMapper {
  static toDomain(record: PrismaCartRecord): Cart {
    return Cart.reconstitute({
      id: record.id,
      owner: mapOwnerToDomain(record),
      branchId: record.branchId,
      items: record.items.map((item) => ({
        id: item.id,
        branchMenuItemId: item.branchMenuItemId,
        quantity: item.quantity,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })),
      status: mapStatusToDomain(record.status),
      convertedToOrderId: record.convertedToOrderId,
      mergedIntoCartId: record.mergedIntoCartId,
      replacedByCartId: record.replacedByCartId,
      version: record.version,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      lastActivityAt: record.lastActivityAt,
    });
  }

  static toPersistence(cart: Cart) {
    const owner = cart.owner;

    return {
      id: cart.id,
      ownerType:
        owner.type === 'CUSTOMER'
          ? PrismaCartOwnerType.CUSTOMER
          : PrismaCartOwnerType.GUEST,
      customerId: owner.type === 'CUSTOMER' ? owner.customerId : null,
      guestId: owner.type === 'GUEST' ? owner.guestId : null,
      branchId: cart.branchId,
      status: cart.status as PrismaCartStatus,
      convertedToOrderId: cart.convertedToOrderId,
      mergedIntoCartId: cart.mergedIntoCartId,
      replacedByCartId: cart.replacedByCartId,
      version: cart.version,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
      lastActivityAt: cart.lastActivityAt,
    };
  }
}
