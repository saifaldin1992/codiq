import { useCallback, useEffect, useState } from "react";
import { dashboardApi as call } from "@/lib/dashboard-api";

/**
 * One plain thread on a dashboard (ر-ب): read it from `url`, post `{ body }` to the same `url`
 * and read it again. A failure is kept as Arabic text for the screen to show.
 */
export function usePlainThread<Page>(url: string) {
  const [page, setPage] = useState<Page | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(
    () =>
      call<Page>(url)
        .then(setPage)
        .catch((error: Error) => setFailure(error.message)),
    [url]
  );
  useEffect(() => {
    void load();
  }, [load]);
  const send = (body: string) =>
    call(url, { method: "POST", body: JSON.stringify({ body }) })
      .then(() => load())
      .then(() => true)
      .catch((error: Error) => (setFailure(error.message), false));
  const fail = (error: Error) => setFailure(error.message);
  return { page, failure, load, send, fail };
}
