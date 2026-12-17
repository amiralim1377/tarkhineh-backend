export const PROMOTION_AUTHORIZATION_PORT = Symbol(
  'PROMOTION_AUTHORIZATION_PORT',
);

export type PromotionResourceDomain = 'CAMPAIGN' | 'PROMOTION' | 'COUPON';

export interface PromotionResourceAuthorizationInput {
  readonly actorUserId: string;
  readonly organizationId: string;
  readonly ownerBranchId: string | null;
  readonly resource: PromotionResourceDomain;
}

export interface PromotionAuthorizationPort {
  canReadResource(input: PromotionResourceAuthorizationInput): Promise<boolean>;

  canManageResource(
    input: PromotionResourceAuthorizationInput,
  ): Promise<boolean>;
}
