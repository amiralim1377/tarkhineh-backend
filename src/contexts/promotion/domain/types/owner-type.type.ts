export const PROMOTION_OWNER_TYPE = {
  ORGANIZATION: 'ORGANIZATION',
  BRANCH: 'BRANCH',
} as const;

export type PromotionOwnerType =
  (typeof PROMOTION_OWNER_TYPE)[keyof typeof PROMOTION_OWNER_TYPE];
