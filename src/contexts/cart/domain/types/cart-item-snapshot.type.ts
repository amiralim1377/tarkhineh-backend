export interface CartItemSnapshot {
  readonly id: string;
  readonly branchMenuItemId: string;
  readonly quantity: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}
