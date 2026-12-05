/**
 * Keyboard focus for an `aria-modal` overlay: it goes INTO the box (unless something inside already
 * took it, e.g. an `autoFocus` field), Tab and Shift+Tab cycle inside it, and Escape calls
 * `onEscape` when one is given. A modal overlay hides the page from a screen reader, so focus left
 * on that page — or walked back to it by Tab — is focus on something nobody can see.
 *
 * Shared by the market's ModalOverlay and the till's dialogs (review 3). Each decides where focus
 * goes back to when it closes: the market returns it to the opener, the till to its scan box.
 */
import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useFocusTrap(box: RefObject<HTMLElement | null>, onEscape?: () => void) {
  const escape = useRef(onEscape);
  escape.current = onEscape;

  useEffect(() => {
    const node = box.current;
    if (node && !node.contains(document.activeElement)) {
      (node.querySelector<HTMLElement>(FOCUSABLE) ?? node).focus();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && escape.current) {
        event.stopPropagation();
        escape.current();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return event.preventDefault();
      const [first, last] = [items[0], items[items.length - 1]];
      const outside = !node.contains(document.activeElement);
      if (event.shiftKey && (outside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [box]);
}
