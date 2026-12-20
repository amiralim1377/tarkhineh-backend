import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_LIFECYCLE_ACTOR_TYPE,
  type OrderLifecycleActorType,
} from '../types/order-lifecycle-actor-type.type.js';
import {
  ORDER_STATUS,
  type OrderStatus,
} from '../types/order-status.type.js';
import {
  assertValidOrderTimestamp,
  normalizeOptionalOrderText,
} from './order-validation.helper.js';

export interface OrderStatusHistoryEntryProps {
  readonly fromStatus: OrderStatus | null;
  readonly toStatus: OrderStatus;
  readonly changedByActorType: OrderLifecycleActorType;
  readonly changedByUserId: string | null;
  readonly reason?: string | null;
  readonly occurredAt: Date;
}

export class OrderStatusHistoryEntry {
  private constructor(
    private readonly props: {
      readonly fromStatus: OrderStatus | null;
      readonly toStatus: OrderStatus;
      readonly changedByActorType: OrderLifecycleActorType;
      readonly changedByUserId: string | null;
      readonly reason: string | null;
      readonly occurredAt: Date;
    },
  ) {}

  static create(
    props: OrderStatusHistoryEntryProps,
  ): OrderStatusHistoryEntry {
    if (
      props.fromStatus !== null &&
      !Object.values(ORDER_STATUS).includes(props.fromStatus)
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
        `Invalid fromStatus "${String(props.fromStatus)}".`,
      );
    }

    if (!Object.values(ORDER_STATUS).includes(props.toStatus)) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
        `Invalid toStatus "${String(props.toStatus)}".`,
      );
    }

    if (props.fromStatus === props.toStatus) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
        `Status history entry cannot represent self-transition "${props.toStatus}".`,
      );
    }

    if (
      !Object.values(ORDER_LIFECYCLE_ACTOR_TYPE).includes(
        props.changedByActorType,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.STATUS_HISTORY_INVALID,
        `Invalid changedByActorType "${String(props.changedByActorType)}".`,
      );
    }

    const changedByUserId = normalizeOptionalOrderText(
      props.changedByUserId,
      'changedByUserId',
    );
    if (
      props.changedByActorType !== ORDER_LIFECYCLE_ACTOR_TYPE.SYSTEM &&
      changedByUserId === null
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
        `Status transition by "${props.changedByActorType}" requires changedByUserId.`,
      );
    }

    return new OrderStatusHistoryEntry({
      fromStatus: props.fromStatus,
      toStatus: props.toStatus,
      changedByActorType: props.changedByActorType,
      changedByUserId,
      reason: normalizeOptionalOrderText(props.reason, 'reason', 500),
      occurredAt: assertValidOrderTimestamp(props.occurredAt, 'occurredAt'),
    });
  }

  get fromStatus(): OrderStatus | null {
    return this.props.fromStatus;
  }

  get toStatus(): OrderStatus {
    return this.props.toStatus;
  }

  get changedByActorType(): OrderLifecycleActorType {
    return this.props.changedByActorType;
  }

  get changedByUserId(): string | null {
    return this.props.changedByUserId;
  }

  get reason(): string | null {
    return this.props.reason;
  }

  get occurredAt(): Date {
    return new Date(this.props.occurredAt.getTime());
  }
}
