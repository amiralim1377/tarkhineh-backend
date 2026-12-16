export interface IssuedGuestCartSession {
  readonly guestId: string;
  readonly rawSessionToken: string;
  readonly rawCsrfToken: string;
  readonly expiresAt: Date;
}
