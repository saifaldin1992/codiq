/**
 * Ideas study ل-9 — «تغييرات غير محفوظة»: while `dirty`, closing the tab or
 * reloading the page asks the browser's own «leave this page?» first. The
 * browser writes that question itself; a page can only ask for it.
 */
import { useEffect } from "react";

export function useLeaveWarning(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
}
