/**
 * ق-555 — an option's own name, or null for the one plain option of a product, which carries the
 * product's name. «Default» does not say it: the first of a product's sizes is its default too.
 */
export const optionName = (option: { name: string }, product: { name: string } | null) =>
  option.name === product?.name ? null : option.name;
