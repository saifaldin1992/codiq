/** What was bought, in full: «قميص — أحمر / L». A product of one kind is named once. */
export const lineName = (
  product: string,
  variant?: string | null,
  addons: { name: string }[] = []
) =>
  [
    variant && variant !== product ? `${product} — ${variant}` : product,
    ...addons.map((addon) => addon.name),
  ].join(" + ");
