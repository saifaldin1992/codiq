/**
 * ق-494 — one panel's own reading of what it shows. A reading that fails says so where the panel
 * stands, with a button to ask again (`<PanelNotRead>`), instead of the panel being gone. For a
 * person the server does not open it to (403) there is nothing to say: the panel is not his.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { dashboardApi, DashboardApiError, failureText } from "@/lib/dashboard-api";

const notHis = (error: unknown) => error instanceof DashboardApiError && error.status === 403;

/** `key` is where the panel's part sits in the answer; without one it is the whole answer. */
export function usePanelRead<View>(url: string, key?: string) {
  const [view, setView] = useState<View | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const shown = useRef<string | null>(null);
  const begin = useLatestRequest();
  const reload = useCallback(async () => {
    // Whoever awaits this is always answered, also when a newer reading took its place.
    const isCurrent = begin();
    try {
      const answer = await dashboardApi<Record<string, View>>(url);
      if (!isCurrent()) return;
      shown.current = url;
      setView(key ? answer[key] : (answer as View));
      setFailure(null);
    } catch (error) {
      if (!isCurrent()) return;
      // Read again after an act, what is on the screen stays; of another address, it goes.
      if (shown.current !== url) setView(null);
      setFailure(notHis(error) ? null : failureText(error));
      setCode(error instanceof DashboardApiError ? error.code : null);
    }
  }, [url, key, begin]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { view, setView, reload, unread: view ? null : failure, code };
}
