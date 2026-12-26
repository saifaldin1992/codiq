/**
 * A store's short curated list on a merchant screen (brands ك-3, bundles م-4): the rows, the
 * error line, and `act` — every change runs once, says it is done, and reloads the list; `reload`
 * is for a form that keeps its own refusal beside it.
 * `scope` is what `fetchRows` reads the list for (the store's API base, or its slug).
 */
import { useCallback, useEffect, useState } from "react";
import { notifyDone } from "@/lib/notify";

export function useStoreList<T>(
  scope: string,
  fetchRows: (scope: string) => Promise<T[]>,
  fallback: string
) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const failed = (error: unknown) => (error instanceof Error ? error.message : fallback);
  const reload = useCallback(async () => {
    try {
      setRows(await fetchRows(scope));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : fallback);
    }
  }, [scope, fetchRows, fallback]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const act = async (change: () => Promise<unknown>, done: string) => {
    setFailure(null);
    try {
      await change();
      notifyDone(done);
      await reload();
      return true;
    } catch (error) {
      setFailure(failed(error));
      return false;
    }
  };
  return { rows, failure, act, reload };
}
