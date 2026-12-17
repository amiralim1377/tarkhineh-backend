export const PROMOTION_STATUS = {
  DRAFT: 'DRAFT',
  ENABLED: 'ENABLED',
  PAUSED: 'PAUSED',
  ARCHIVED: 'ARCHIVED',
} as const;

export type PromotionStatus =
  (typeof PROMOTION_STATUS)[keyof typeof PROMOTION_STATUS];
