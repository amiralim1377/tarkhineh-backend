export const ROUNDING_MODE = {
  HALF_UP: 'HALF_UP',
  HALF_EVEN: 'HALF_EVEN',
  FLOOR: 'FLOOR',
  CEIL: 'CEIL',
} as const;

export type RoundingMode = (typeof ROUNDING_MODE)[keyof typeof ROUNDING_MODE];
