/** PG-8 (ق-76), ق-500 — a new store's first path: the server's answer, which the card draws. */
type OnboardingStepKey =
  | "first_product"
  | "product_image"
  | "delivery_enabled"
  | "order_preview"
  | "store_published"
  | "store_shared";

export interface OnboardingStep {
  key: OnboardingStepKey;
  done: boolean;
  /** Where the merchant goes to finish it. */
  href: string | null;
}

/** An example order built from HIS product — never inserted anywhere. */
export interface ExampleOrder {
  productId: string;
  productName: string;
  pictureId: string | null;
  unitPriceIqd: number;
  quantity: number;
  governorate: string | null;
  deliveryFeeIqd: number;
  totalIqd: number;
}

export interface MerchantOnboarding {
  visible: boolean;
  completedCount: number;
  totalCount: number;
  steps: OnboardingStep[];
  /** ق-500: his product, saved and not shown to shoppers yet; the step publishes it in place. */
  draft: { id: string; name: string } | null;
  preview: ExampleOrder | null;
}
