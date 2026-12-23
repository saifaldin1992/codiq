/**
 * ق-314 — the toast library is fetched the first time something is confirmed in a toast, not
 * with the landing page. `ToastHost` sits in App where <Toaster /> sat; `toasterReady()`
 * mounts the real one on demand and resolves once it listens, so no toast is lost.
 */
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";

/** Without a connection it does not arrive: the toast is not shown, and the page stays. */
const Toaster = lazy<ComponentType<{ onMounted: () => void }>>(() =>
  import("./sonner").then(
    (module) => ({ default: module.Toaster }),
    () => ({ default: () => null })
  )
);

let woken = false;
let wake: (() => void) | null = null;
let listening: () => void = () => undefined;
const mounted = new Promise<void>((resolve) => {
  listening = resolve;
});

/** Mounts the toaster if it is not yet, and resolves when a toast sent now will show. */
export function toasterReady(): Promise<void> {
  if (!woken) {
    woken = true;
    wake?.();
  }
  return mounted;
}

export function ToastHost() {
  const [on, setOn] = useState(woken);
  useEffect(() => {
    wake = () => setOn(true);
    if (woken) setOn(true);
    return () => {
      wake = null;
    };
  }, []);
  if (!on) return null;
  return (
    <Suspense fallback={null}>
      <Toaster onMounted={listening} />
    </Suspense>
  );
}
