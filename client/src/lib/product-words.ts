/** What a product says about itself beside its description, as its page in the store gets it. */
import type { Spec } from "@shared/merchant/spec-kinds";

/** ق-199: a typed attribute group, in the merchant's own vocabulary. */
type AttributeGroup = { group: string; rows: { key: string; value: string }[] };

export type ProductWords = {
  attributes?: AttributeGroup[];
  /** ق-531: the ready boxes he filled, in their order. */
  specs?: Spec[];
  /** ق-531: the tab's whole title, when he wrote one. */
  seoTitle?: string | null;
};
