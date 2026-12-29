/**
 * What the platform opens beside the pixels, one store at a time (ق-569, ق-570): read once, sent
 * again on a press. Until it is opened for his store the answer is nothing, and nothing is shown.
 */
import { useCallback, useEffect, useState } from "react";
import { DashboardApiError, dashboardApi, failureText } from "@/lib/dashboard-api";

const notOpenYet = (error: unknown) =>
  error instanceof DashboardApiError && error.code === "CAPABILITY_UNAVAILABLE";

export function useMarketingExtra<Answer>(storeSlug: string, path: string, failed: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/marketing/${path}`;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** True when the server took it. */
  const send = useCallback(
    async (method: "GET" | "POST" | "PUT", body?: object) => {
      setBusy(true);
      try {
        const init = body ? { method, body: JSON.stringify(body) } : { method };
        setAnswer(await dashboardApi<Answer>(url, init));
        setFailure(null);
        return true;
      } catch (error) {
        if (!notOpenYet(error)) setFailure(failureText(error, failed));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [url, failed]
  );
  useEffect(() => {
    void send("GET");
  }, [send]);
  return { answer, failure, busy, send };
}
