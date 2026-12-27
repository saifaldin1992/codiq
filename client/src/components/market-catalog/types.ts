/** What the server answers for «بيانات السوق»: the market's categories, and a product's row. */
export type MarketNode = { id: number; slug: string; name: string; children: MarketNode[] };
export type Mapping = {
  categories: { id: string; name: string; marketCategoryId: number | null }[];
  marketCategories: MarketNode[];
};
export type Addon = { id?: string; name: string; priceIqd: number; isActive: boolean };
export type Row = {
  id: string;
  name: string;
  priceIqd: number;
  isActive: boolean;
  storeCategory: string | null;
  /** The market shows no product without one. */
  hasPicture: boolean;
  /** Another product on sale in his store has the same name. */
  sharesName: boolean;
  effectiveMarketCategoryId: number | null;
  marketCategoryId: number | null;
  compareAtPriceIqd: number | null;
  condition: "new" | "used" | "refurbished";
  tags: string[];
  specs: { name: string; value: string }[];
  isPreorder: boolean;
  preorderReleaseOn: string | null;
  preorderShipsBy: string | null;
  preorderCap: number | null;
  maxPerOrder: number | null;
  instalmentsEligible: boolean;
  instalmentsCashPrice: boolean;
  addons: Addon[];
};
