import type { StaffOrderCancellationCategory } from '../../../domain/types/order-cancellation-category.type.js';

export interface CancelOrderByStaffCommandInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly branchId: string;
  readonly orderId: string;
  readonly reason: string;
  readonly category?: StaffOrderCancellationCategory;
}

export class CancelOrderByStaffCommand {
  constructor(readonly input: CancelOrderByStaffCommandInput) {}
}
