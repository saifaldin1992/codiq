/** What a store's public settings say of an order there; a key is ABSENT when it is unsaid. */
export type StoreOrderTerms = {
  freeDeliveryFromIqd?: number; // ق-524
  pickup?: { latitude: number; longitude: number }; // ق-525
  minOrderIqd?: number; // ق-526
  asksSecondPhone?: true;
  asksNote?: true;
};
