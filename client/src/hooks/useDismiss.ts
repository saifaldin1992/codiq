/** An open list closes when a person presses anywhere outside it, or Escape. */
import { type RefObject, useEffect, useRef } from "react";

export function useDismiss<Box extends HTMLElement>(
  open: boolean,
  close: () => void
): RefObject<Box | null> {
  const box = useRef<Box>(null);
  const last = useRef(close);
  last.current = close;
  useEffect(() => {
    if (!open) return;
    const pressed = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) last.current();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") last.current();
    };
    document.addEventListener("pointerdown", pressed);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", pressed);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return box;
}
