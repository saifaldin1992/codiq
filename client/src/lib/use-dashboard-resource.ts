/**
 * One dashboard resource: loaded once, reloaded after every action, with the last failure kept
 * for the screen to show. `act` runs a write and answers its result, or null when it failed.
 * Only the latest load writes the screen (G-05): the read an action started is newer than the
 * one it found on its way.
 */
import { useCallback, useEffect, useState } from "react";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { dashboardApi, failureText } from "@/lib/dashboard-api";

export function useDashboardResource<T>(url: string, fallbackError: string) {
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const latest = useLatestOnly();
  const reload = useCallback(() => {
    setFailure(null);
    latest(dashboardApi<T>(url)).then(setData, (error) =>
      setFailure(failureText(error, fallbackError))
    );
  }, [url, fallbackError, latest]);
  useEffect(reload, [reload]);
  const act = async <R>(run: () => Promise<R>) => {
    setFailure(null);
    try {
      const answer = await run();
      reload();
      return answer;
    } catch (error) {
      setFailure(failureText(error, fallbackError));
      return null;
    }
  };
  return { data, failure, act, reload };
}
