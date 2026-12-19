/**
 * One dashboard resource: loaded once, reloaded after every action, with the last failure kept
 * for the screen to show. `act` runs a write and answers its result, or null when it failed.
 */
import { useCallback, useEffect, useState } from "react";
import { dashboardApi } from "@/lib/dashboard-api";

export function useDashboardResource<T>(url: string, fallbackError: string) {
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(() => {
    dashboardApi<T>(url)
      .then(setData)
      .catch((error: Error) => setFailure(error.message));
  }, [url]);
  useEffect(load, [load]);
  const act = async <R>(run: () => Promise<R>) => {
    setFailure(null);
    try {
      const answer = await run();
      load();
      return answer;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : fallbackError);
      return null;
    }
  };
  return { data, failure, act };
}
