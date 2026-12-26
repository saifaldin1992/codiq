/** What the store wrote for its shoppers to read: its three policies and (ق-211) its own pages. */
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore } from "../db/tenant-router.js";
import { POLICY_KINDS, POLICY_TITLES } from "../http/schemas/storefront-config.schema.js";
import type { PolicyKind } from "../http/schemas/storefront-config.schema.js";
import { resolveCustomPages } from "./storefront-saved-lists.js";

type PolicyTexts = {
  policyReturn: string | null;
  policyPrivacy: string | null;
  policyDelivery: string | null;
};

export function policyText(row: PolicyTexts, kind: PolicyKind): string | null {
  if (kind === "return") return row.policyReturn;
  return kind === "privacy" ? row.policyPrivacy : row.policyDelivery;
}

export async function storePolicy(
  storeId: string,
  rawKind: string
): Promise<{ kind: PolicyKind; title: string; body: string }> {
  const kind = POLICY_KINDS.find((entry) => entry === rawKind);
  if (!kind) throw new HttpError(404, "RESOURCE_NOT_FOUND", "السياسة المطلوبة غير موجودة.");
  const row = await (
    await dbForStore(storeId)
  ).store.findUnique({
    where: { id: storeId },
    select: { policyReturn: true, policyPrivacy: true, policyDelivery: true },
  });
  const body = row ? policyText(row, kind) : null;
  if (!body) throw new HttpError(404, "RESOURCE_NOT_FOUND", "لم يكتب المتجر هذه السياسة بعد.");
  return { kind, title: POLICY_TITLES[kind], body };
}

/**
 * ق-211 — one of the merchant's own pages, by its slug.
 *
 * Deliberately the same shape `storePolicy` returns, so the storefront draws both
 * with one component: a title and a body, or a 404. A slug that is not in the
 * array is not found — there is no «empty page» state for a page the merchant
 * never wrote.
 */
export async function storeCustomPage(
  storeId: string,
  rawSlug: string
): Promise<{ slug: string; title: string; body: string }> {
  const slug = String(rawSlug ?? "")
    .trim()
    .toLowerCase();
  const row = await (
    await dbForStore(storeId)
  ).store.findUnique({
    where: { id: storeId },
    select: { customPages: true },
  });
  const page = resolveCustomPages(row?.customPages).find((entry) => entry.slug === slug);
  if (!page) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الصفحة المطلوبة غير موجودة.");
  return { slug: page.slug, title: page.title, body: page.body };
}
