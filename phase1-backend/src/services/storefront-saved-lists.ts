/**
 * The two lists a store keeps as JSON — its home sections and its own footer pages — read
 * defensively: what no longer parses never takes the storefront down.
 */
import {
  HOME_SECTION_DEFAULT_TITLES,
  HOME_SECTION_KEYS,
  customPagesSchema,
  homeSectionsSchema,
  type CustomPageInput,
  type HomeSectionKey,
} from "../http/schemas/storefront-config.schema.js";

export interface HomeSectionView {
  key: HomeSectionKey;
  enabled: boolean;
  title: string;
}

/**
 * The stored list is a DELTA, not the truth: it may be empty, partial, or from
 * before a section existed. The resolved list is always complete and ordered —
 * stored entries first in their order, then every section the merchant never
 * mentioned, on, with its default title.
 */
export function resolveHomeSections(stored: unknown): HomeSectionView[] {
  const parsed = homeSectionsSchema.safeParse(stored);
  const chosen = parsed.success ? parsed.data : [];
  const seen = new Set<HomeSectionKey>();
  const out: HomeSectionView[] = [];
  for (const entry of chosen) {
    if (seen.has(entry.key)) continue;
    seen.add(entry.key);
    out.push({
      key: entry.key,
      enabled: entry.enabled,
      title: entry.title?.trim() || HOME_SECTION_DEFAULT_TITLES[entry.key],
    });
  }
  // ق-536: a list saved before there were pinned products has them first, under the slides.
  if (out.length && !seen.has("pinned")) {
    seen.add("pinned");
    const title = HOME_SECTION_DEFAULT_TITLES.pinned;
    out.splice(out[0]?.key === "banners" ? 1 : 0, 0, { key: "pinned", enabled: true, title });
  }
  for (const key of HOME_SECTION_KEYS) {
    if (!seen.has(key)) out.push({ key, enabled: true, title: HOME_SECTION_DEFAULT_TITLES[key] });
  }
  return out;
}

/**
 * ق-211 — the stored pages, read defensively for the same reason the sections
 * are: the column is JSONB, and a payload that predates a rule must not take a
 * whole storefront down. A page that no longer parses is dropped, not repaired.
 */
export function resolveCustomPages(stored: unknown): CustomPageInput[] {
  const parsed = customPagesSchema.safeParse(stored);
  return parsed.success ? parsed.data : [];
}
