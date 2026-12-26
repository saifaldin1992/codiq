/** Seconds until something may be asked for again, counted down on screen (ق-515). */
import { useEffect, useState } from "react";

export function useCountdown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return undefined;
    const tick = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(tick);
  }, [left]);
  return [left, setLeft] as const;
}
