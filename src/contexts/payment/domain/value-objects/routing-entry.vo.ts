import { InvalidPaymentDataError } from '../errors/payment-domain.errors.js';
import { PAYMENT_ERROR_CODE } from '../errors/payment-error-code.js';
import { normalizeRequiredPaymentText } from './payment-validation.helper.js';

export interface RoutingEntryProps {
  readonly merchantAccountId: string;
  readonly priority: number;
  readonly customerSelectable: boolean;
  readonly automaticEligible: boolean;
  readonly enabled: boolean;
}

const MAX_PRIORITY = 10_000;

export class RoutingEntry {
  private constructor(
    readonly merchantAccountId: string,
    readonly priority: number,
    readonly customerSelectable: boolean,
    readonly automaticEligible: boolean,
    readonly enabled: boolean,
  ) {}

  static create(props: RoutingEntryProps): RoutingEntry {
    const merchantAccountId = normalizeRequiredPaymentText(
      props.merchantAccountId,
      'merchantAccountId',
      128,
      PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
    );

    if (
      typeof props.priority !== 'number' ||
      !Number.isSafeInteger(props.priority) ||
      props.priority < 0 ||
      props.priority > MAX_PRIORITY
    ) {
      throw new InvalidPaymentDataError(
        PAYMENT_ERROR_CODE.ROUTING_POLICY_INVALID,
        `Routing entry priority must be an integer between 0 and ${MAX_PRIORITY}.`,
      );
    }

    return new RoutingEntry(
      merchantAccountId,
      props.priority,
      Boolean(props.customerSelectable),
      Boolean(props.automaticEligible),
      Boolean(props.enabled),
    );
  }
}
