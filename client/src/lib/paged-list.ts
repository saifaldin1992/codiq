/**
 * Reading a paged list (`{ <key>: T[], nextCursor }`) past its first page — review batch 7, ت-٤.
 *
 * Phase 20-2 gave every growing list on the server a cursor; several screens kept reading page
 * one only, with nothing to say so. These three calls are what they needed:
 *
 *   fetchPage       one page, for a screen with a «تحميل المزيد» (LoadMoreButton)
 *   refetchPages    the pages already on screen again, after an edit — the reader stays where
 *                   he was instead of being thrown back to page one
 *   fetchAllPages   every page, for a picker (a <select> cannot «load more»), with a ceiling
 *
 * The guard `paged-screens.guard.mjs` refuses a screen that reads a paged list without one.
 */
import { dashboardApi } from "@/lib/dashboard-api";

/** `searchCapped`: the search matched more than the list shows (ق-546). */
export type ListEnd = { nextCursor: string | null; searchCapped: boolean };
type Page<T> = ListEnd & { rows: T[] };

const withCursor = (url: string, cursor?: string | null) =>
  cursor ? `${url}${url.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}` : url;

export async function fetchPage<T>(url: string, key: string, cursor?: string | null) {
  const body = await dashboardApi<Record<string, unknown>>(withCursor(url, cursor));
  return {
    rows: (body[key] as T[] | undefined) ?? [],
    nextCursor: (body.nextCursor as string | null | undefined) ?? null,
    searchCapped: body.searchCapped === true,
    /** The answer itself, for what a page carries beside its rows. */
    body,
  };
}

/** Page after page until at least `atLeast` rows are back (or the list ends). */
export async function refetchPages<T>(url: string, key: string, atLeast: number): Promise<Page<T>> {
  const rows: T[] = [];
  let page: Page<T>;
  let cursor: string | null = null;
  do {
    page = await fetchPage<T>(url, key, cursor);
    rows.push(...page.rows);
    cursor = page.nextCursor;
  } while (cursor && rows.length < atLeast);
  return { rows, nextCursor: cursor, searchCapped: page.searchCapped };
}

/** Every page, for a picker. `maxPages` keeps a huge store from becoming a hundred requests. */
export async function fetchAllPages<T>(url: string, key: string, maxPages = 20): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | null = null;
  for (let at = 0; at < maxPages; at += 1) {
    const page: Page<T> = await fetchPage<T>(url, key, cursor);
    rows.push(...page.rows);
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  return rows;
}
