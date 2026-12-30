import { InvalidOrderDataError } from '../errors/invalid-order-data.error.js';
import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  ORDER_CANCELLATION_CATEGORY,
  type OrderCancellationCategory,
} from '../types/order-cancellation-category.type.js';
import {
  ORDER_LIFECYCLE_ACTOR_TYPE,
  type OrderLifecycleActorType,
} from '../types/order-lifecycle-actor-type.type.js';
import {
  assertValidOrderTimestamp,
  normalizeOptionalOrderText,
  normalizeRequiredOrderText,
} from './order-validation.helper.js';

export interface OrderCancellationDetailsProps {
  readonly cancelledByActorType: OrderLifecycleActorType;
  readonly cancelledByUserId: string | null;
  readonly cancellationCategory: OrderCancellationCategory | null;
  readonly reason: string;
  readonly cancelledAt: Date;
}

export class OrderCancellationDetails {
  private constructor(
    private readonly props: {
      readonly cancelledByActorType: OrderLifecycleActorType;
      readonly cancelledByUserId: string | null;
      readonly cancellationCategory: OrderCancellationCategory | null;
      readonly reason: string;
      readonly cancelledAt: Date;
    },
  ) {}

  static create(
    props: OrderCancellationDetailsProps,
  ): OrderCancellationDetails {
    if (
      !Object.values(ORDER_LIFECYCLE_ACTOR_TYPE).includes(
        props.cancelledByActorType,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `Invalid cancellation actor type "${String(props.cancelledByActorType)}".`,
      );
    }

    if (
      props.cancellationCategory !== null &&
      !Object.values(ORDER_CANCELLATION_CATEGORY).includes(
        props.cancellationCategory,
      )
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.INVALID_DATA,
        `Invalid cancellation category "${String(props.cancellationCategory)}".`,
      );
    }

    const cancelledByUserId = normalizeOptionalOrderText(
      props.cancelledByUserId,
      'cancelledByUserId',
    );
    if (
      props.cancelledByActorType !== ORDER_LIFECYCLE_ACTOR_TYPE.SYSTEM &&
      cancelledByUserId === null
    ) {
      throw new InvalidOrderDataError(
        ORDER_ERROR_CODE.ACTOR_USER_ID_REQUIRED,
        `Cancellation actor type "${props.cancelledByActorType}" requires cancelledByUserId.`,
      );
    }

    const reason = normalizeRequiredOrderText(
      props.reason,
      ORDER_ERROR_CODE.CANCELLATION_REASON_REQUIRED,
      'Cancellation reason',
      500,
    );

    const cancelledAt = assertValidOrderTimestamp(
      props.cancelledAt,
      'cancelledAt',
    );

    return new OrderCancellationDetails({
      cancelledByActorType: props.cancelledByActorType,
      cancelledByUserId,
      cancellationCategory: props.cancellationCategory,
      reason,
      cancelledAt,
    });
  }

  get cancelledByActorType(): OrderLifecycleActorType {
    return this.props.cancelledByActorType;
  }

  get cancelledByUserId(): string | null {
    return this.props.cancelledByUserId;
  }

  get cancellationCategory(): OrderCancellationCategory | null {
    return this.props.cancellationCategory;
  }

  get reason(): string {
    return this.props.reason;
  }

  get cancelledAt(): Date {
    return new Date(this.props.cancelledAt.getTime());
  }
}
