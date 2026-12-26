/** ق-535 — moving a category among those beside it; its branches go with it. */
type Node = { id: string; parentCategoryId?: string | null };

const beside = <T extends Node>(all: T[], one: T) =>
  all.filter((other) => (other.parentCategoryId ?? null) === (one.parentCategoryId ?? null));

/** The list with `id` standing where `overId` stands; as it was when they are not siblings. */
export function movedTo<T extends Node>(all: T[], id: string, overId: string): T[] {
  const one = all.find((category) => category.id === id);
  if (!one || id === overId) return all;
  const siblings = beside(all, one);
  const to = siblings.findIndex((category) => category.id === overId);
  if (to < 0) return all;
  const arranged = siblings.filter((category) => category.id !== id);
  arranged.splice(to, 0, one);
  // The places the siblings held are filled again in their new order.
  return all.map((category) => (siblings.includes(category) ? arranged.shift()! : category));
}

/** The sibling `by` places away, or null at either end. */
export function siblingAt<T extends Node>(all: T[], id: string, by: number) {
  const one = all.find((category) => category.id === id);
  if (!one) return null;
  const siblings = beside(all, one);
  return siblings[siblings.indexOf(one) + by] ?? null;
}

/** `id` itself, or the one it sits under, that stands beside `one`; null when none does. */
export function siblingAbove<T extends Node>(all: T[], one: T, id: string | undefined) {
  let at = all.find((category) => category.id === id);
  while (at && (at.parentCategoryId ?? null) !== (one.parentCategoryId ?? null)) {
    const above: string | null = at.parentCategoryId ?? null;
    at = all.find((category) => category.id === above);
  }
  return at ?? null;
}
