import { ORDER_ERROR_CODE } from '../errors/order-error-code.js';
import {
  normalizeOptionalOrderText,
  normalizeRequiredOrderText,
} from './order-validation.helper.js';

export interface OrderBranchSnapshotProps {
  readonly branchId: string;
  readonly organizationId: string;
  readonly nameFa: string;
  readonly nameEn?: string | null;
}

export class OrderBranchSnapshot {
  private constructor(
    private readonly props: {
      readonly branchId: string;
      readonly organizationId: string;
      readonly nameFa: string;
      readonly nameEn: string | null;
    },
  ) {}

  static create(props: OrderBranchSnapshotProps): OrderBranchSnapshot {
    return new OrderBranchSnapshot({
      branchId: normalizeRequiredOrderText(
        props.branchId,
        ORDER_ERROR_CODE.BRANCH_ID_REQUIRED,
        'Branch ID',
      ),
      organizationId: normalizeRequiredOrderText(
        props.organizationId,
        ORDER_ERROR_CODE.ORGANIZATION_ID_REQUIRED,
        'Organization ID',
      ),
      nameFa: normalizeRequiredOrderText(
        props.nameFa,
        ORDER_ERROR_CODE.BRANCH_NAME_REQUIRED,
        'Branch Persian name',
        200,
      ),
      nameEn: normalizeOptionalOrderText(
        props.nameEn,
        'Branch English name',
        200,
      ),
    });
  }

  get branchId(): string {
    return this.props.branchId;
  }

  get organizationId(): string {
    return this.props.organizationId;
  }

  get nameFa(): string {
    return this.props.nameFa;
  }

  get nameEn(): string | null {
    return this.props.nameEn;
  }
}
