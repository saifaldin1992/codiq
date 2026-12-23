/** What was bought, in full: «قميص — أحمر / L». A product of one kind is named once. */
export const lineName = (product: string, variant?: string | null) =>
  variant && variant !== product ? `${product} — ${variant}` : product;
