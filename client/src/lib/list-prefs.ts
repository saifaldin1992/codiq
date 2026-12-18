/**
 * Ideas study ل-10 — how a merchant likes a list: which columns it shows and how many rows a page
 * loads. A per-viewer convenience, so it lives in this browser's storage; a blocked or empty
 * storage simply means the defaults (every column, 25 rows).
 */
import { useCallback, useState } from "react";

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

type Stored = { hidden: string[]; pageSize: PageSize };
const storageKey = (list: string) => `codiq.list.${list}`;

function read(list: string, fallback: PageSize): Stored {
  try {
    const raw = JSON.parse(window.localStorage.getItem(storageKey(list)) ?? "null");
    const hidden = Array.isArray(raw?.hidden)
      ? raw.hidden.filter((c: unknown) => typeof c === "string")
      : [];
    const pageSize = PAGE_SIZES.includes(raw?.pageSize) ? (raw.pageSize as PageSize) : fallback;
    return { hidden, pageSize };
  } catch {
    return { hidden: [], pageSize: fallback };
  }
}

/** `fallback`: the list's page size before the merchant picks one (the products list: 100). */
export function useListPrefs<Column extends string>(list: string, fallback: PageSize = 25) {
  const [prefs, setPrefs] = useState<Stored>(() => read(list, fallback));
  const save = useCallback(
    (next: Stored) => {
      setPrefs(next);
      try {
        window.localStorage.setItem(storageKey(list), JSON.stringify(next));
      } catch {
        // storage blocked: the choice still holds for this visit
      }
    },
    [list]
  );
  return {
    pageSize: prefs.pageSize,
    shows: (column: Column) => !prefs.hidden.includes(column),
    toggle: (column: Column) =>
      save({
        ...prefs,
        hidden: prefs.hidden.includes(column)
          ? prefs.hidden.filter((c) => c !== column)
          : [...prefs.hidden, column],
      }),
    setPageSize: (pageSize: PageSize) => save({ ...prefs, pageSize }),
  };
}

export type ListPrefs<Column extends string> = ReturnType<typeof useListPrefs<Column>>;
