/** A category as the store's shoppers see it. */
export type StorefrontCategory = {
  id: string;
  name: string;
  parentCategoryId?: string | null;
  imageUrl?: string | null; // ق-535
};
