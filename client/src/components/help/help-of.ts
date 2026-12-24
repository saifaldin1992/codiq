import { merchantHome } from "@/config/merchant-nav";

/** What «ساعدني» explains: a screen's key in the `ar-help-*` words, and the name on its head. */
export type HelpOf = { id: string; page: string; storeSlug?: string };

const ACTION_NEEDED = "orders-action-needed";

/** Every screen has its own explanation; an open order has one, and every list of them another. */
export function helpId(address: string, order: { kind: "list" | "detail" } | null): string {
  if (order?.kind === "detail") return "order";
  const id = address.slice(merchantHome.length + 1).replace(/\//g, "-");
  if (order) return id === ACTION_NEEDED ? id : "orders";
  return id || "home";
}
