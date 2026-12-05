/**
 * The market's hand-built sheets and zoom: an `aria-modal` overlay hides the page from a screen
 * reader, so focus must go INTO it, stay there, leave with Escape, and come back to what opened
 * it. Before this, focus stayed on the hidden page and Escape did nothing — a keyboard user was
 * stuck behind his own sheet.
 */
import { useEffect, useRef, type ReactNode } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ModalOverlay(props: {
  label: string;
  onClose: () => void;
  className: string;
  testId?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(props.onClose);
  close.current = props.onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const node = box.current;
    (node?.querySelector<HTMLElement>(FOCUSABLE) ?? node)?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return event.preventDefault();
      const [first, last] = [items[0], items[items.length - 1]];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      ref={box}
      tabIndex={-1}
      className={`${props.className} outline-none`}
      role="dialog"
      aria-modal="true"
      aria-label={props.label}
      onClick={props.onClose}
      data-testid={props.testId}
    >
      {props.children}
    </div>
  );
}
