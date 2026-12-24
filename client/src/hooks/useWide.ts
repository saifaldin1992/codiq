import { useSyncExternalStore } from "react";

/** Room for a panel beside a dashboard's page: its menu, the page and the panel all fit. */
const BESIDE = "(min-width: 1280px)";

function watch(tell: () => void) {
  const query = matchMedia(BESIDE);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
}

export const useWide = () => useSyncExternalStore(watch, () => matchMedia(BESIDE).matches);
