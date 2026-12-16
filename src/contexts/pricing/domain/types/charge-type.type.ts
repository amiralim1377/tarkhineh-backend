export const CHARGE_TYPE = {
  PACKAGING: 'PACKAGING',
  DELIVERY: 'DELIVERY',
  SERVICE: 'SERVICE',
  OTHER: 'OTHER',
} as const;

export type ChargeType = (typeof CHARGE_TYPE)[keyof typeof CHARGE_TYPE];
