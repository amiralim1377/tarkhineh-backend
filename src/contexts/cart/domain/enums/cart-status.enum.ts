export enum CartStatus {
  /**
   * The cart is active and can be modified by its owner.
   */
  ACTIVE = 'ACTIVE',

  /**
   * The cart has been successfully converted into an order.
   */
  CONVERTED = 'CONVERTED',

  /**
   * The cart's items have been transferred to another cart.
   */
  MERGED = 'MERGED',

  /**
   * The cart has been replaced by another cart based on the owner's choice.
   */
  REPLACED = 'REPLACED',

  /**
   * The cart has expired and is no longer available for use.
   */
  EXPIRED = 'EXPIRED',

  /**
   * The cart has been inactive without being converted into an order.
   */
  ABANDONED = 'ABANDONED',
}
