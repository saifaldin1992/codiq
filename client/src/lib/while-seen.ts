/**
 * ق-484 — `work` again every `everyMs` while the page is seen, and at once when the person comes
 * back to it. One at a time: a slow answer is waited for, not asked for twice.
 */
import { useEffect, useRef } from "react";

export function useWhileSeen(everyMs: number, work: () => Promise<unknown>) {
  const latest = useRef(work);
  useEffect(() => {
    latest.current = work;
  });
  useEffect(() => {
    let busy = false;
    const again = async () => {
      if (document.hidden || busy) return;
      busy = true;
      await latest.current().catch(() => undefined); // the next look asks again
      busy = false;
    };
    const timer = window.setInterval(() => void again(), everyMs);
    const seen = () => void again();
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [everyMs]);
}
