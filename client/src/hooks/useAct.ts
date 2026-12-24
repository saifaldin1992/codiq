/**
 * ق-498 — one act at a time: a second press while the first is on its way does nothing, and a
 * refusal is said where the screen says it. Resolves true once the act is done.
 */
import { useCallback, useRef, useState } from "react";
import { failureText } from "@/lib/dashboard-api";

export function useAct(fail: (words: string) => void) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const act = useCallback(
    async (work: () => Promise<unknown>) => {
      if (running.current) return false;
      running.current = true;
      setBusy(true);
      try {
        return (await work()) !== false;
      } catch (error) {
        fail(failureText(error));
        return false;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [fail]
  );
  return { busy, act };
}
