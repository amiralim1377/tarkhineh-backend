export const STACKING_MODE = {
  COMBINABLE: 'COMBINABLE',
  EXCLUSIVE: 'EXCLUSIVE',
  EXCLUSIVE_IN_GROUP: 'EXCLUSIVE_IN_GROUP',
} as const;

export type StackingMode =
  (typeof STACKING_MODE)[keyof typeof STACKING_MODE];
