/**
 * ق-480 — what a person is writing over something saved.
 *
 * It starts as the saved value and is replaced only when the saved value itself changes. The same
 * value read again (another card was saved, the list was refreshed) takes nothing away.
 */
import { useCallback, useState } from "react";

export function useTyped<T>(saved: T) {
  const key = JSON.stringify(saved);
  const [held, setHeld] = useState({ key, value: saved });
  // Replaced while drawing, not after: the old writing is never shown over the new value.
  if (held.key !== key) setHeld({ key, value: saved });
  const write = useCallback(
    (next: T | ((current: T) => T)) =>
      setHeld((now) => ({
        key: now.key,
        value: typeof next === "function" ? (next as (current: T) => T)(now.value) : next,
      })),
    []
  );
  return [held.key === key ? held.value : saved, write] as const;
}
