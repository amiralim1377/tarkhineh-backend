export const ORDER_LIFECYCLE_ACTOR_TYPE = {
  CUSTOMER: 'CUSTOMER',
  STAFF: 'STAFF',
  SYSTEM: 'SYSTEM',
} as const;

export type OrderLifecycleActorType =
  (typeof ORDER_LIFECYCLE_ACTOR_TYPE)[keyof typeof ORDER_LIFECYCLE_ACTOR_TYPE];
